import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import Module from "manifold-3d";
import { beforeAll, describe, expect, test } from "vitest";
import { fileNameFor, to3mf, toStlZip } from "./export";
import { buildKeyring, type KeyringModel, type Mesh } from "./geometry";
import { DEFAULT_COLOURS, DEFAULT_SHAPE, type KeyringShape } from "./params";
import { toSfnt } from "./sfnt";
import { parseFont, shapeText, type Typeface } from "./shaping";

const FONTS = [
  "luckiest-guy-latin-400",
  "titan-one-latin-400",
  "lilita-one-latin-400",
  "fredoka-latin-700",
  "baloo-2-latin-800",
  "chewy-latin-400",
  "bangers-latin-400",
  "bungee-latin-400",
  "righteous-latin-400",
  "archivo-black-latin-400",
  "lobster-latin-400",
  "pacifico-latin-400",
];

function load(file: string) {
  const family = file.split("-latin")[0];
  return parseFont(
    readFileSync(
      `node_modules/@fontsource/${family}/files/${file}-normal.woff`,
    ),
  );
}

let wasm: Awaited<ReturnType<typeof Module>>;
let luckiestGuy: Typeface;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
  luckiestGuy = [load("luckiest-guy-latin-400")];
});

function build(options: Partial<KeyringShape> = {}, typeface = luckiestGuy) {
  const shape = { ...DEFAULT_SHAPE, ...options };
  const { contours } = shapeText(
    typeface,
    shape.text,
    shape.capHeight,
    shape.letterSpacing,
  );
  return buildKeyring(wasm, contours, shape);
}

function built(...args: Parameters<typeof build>): KeyringModel {
  const model = build(...args);
  if (!model) throw new Error("Nothing was built");
  return model;
}

/** Every edge must be shared by two triangles running in opposite directions. */
function openEdges({ triangles }: Mesh): number {
  const edges = new Map<string, number>();
  for (let i = 0; i < triangles.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const from = triangles[i + j];
      const to = triangles[i + ((j + 1) % 3)];
      edges.set(`${from},${to}`, (edges.get(`${from},${to}`) ?? 0) + 1);
    }
  }
  return [...edges].filter(([edge, count]) => {
    const [from, to] = edge.split(",");
    return count !== 1 || edges.get(`${to},${from}`) !== 1;
  }).length;
}

function pieces({ positions, triangles }: Mesh): number {
  const parent = Array.from({ length: positions.length / 3 }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < triangles.length; i += 3) {
    parent[find(triangles[i])] = find(triangles[i + 1]);
    parent[find(triangles[i + 1])] = find(triangles[i + 2]);
  }
  return new Set(parent.map((_, i) => find(i))).size;
}

/** V - E + F = 2 - 2 * holes, for a single closed piece. */
function throughHoles({ positions, triangles }: Mesh): number {
  const faces = triangles.length / 3;
  return 1 - (positions.length / 3 - faces * 1.5 + faces) / 2;
}

function heights({ positions }: Mesh): number[] {
  const zs = new Set<number>();
  for (let i = 2; i < positions.length; i += 3) zs.add(positions[i]);
  return [...zs].sort((a, b) => a - b);
}

function readStl(stl: Uint8Array) {
  const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  const count = view.getUint32(80, true);
  expect(stl.byteLength).toBe(84 + count * 50);

  let volume = 0;
  const zs = new Set<number>();
  for (let i = 0; i < count; i++) {
    const [a, b, c, d, e, f, g, h, k] = Array.from({ length: 9 }, (_, j) =>
      view.getFloat32(84 + i * 50 + 12 + j * 4, true),
    );
    volume +=
      (a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g)) / 6;
    [c, f, k].forEach((z) => zs.add(z));
  }
  return { count, volume, heights: [...zs].sort((a, b) => a - b) };
}

const width = (typeface: Typeface, text: string) => {
  const xs = shapeText(typeface, text, 10, 0).contours.flatMap((c) =>
    c.map(([x]) => x),
  );
  return Math.max(...xs) - Math.min(...xs);
};

describe("shaping", () => {
  test("applies the font's kerning", () => {
    // "AV" is a classic kerning pair, whereas "HH" shouldn't move.
    const font = load("archivo-black-latin-400");
    const pen = (text: string) => {
      const single = [...text].map((char) => width([font], `H${char}H`));
      return { together: width([font], `H${text}H`), single };
    };
    const { together, single } = pen("AV");
    const unkerned = single[0] + single[1] - width([font], "HH");
    expect(together).toBeLessThan(unkerned - 0.2);
  });

  test("scales every font to the same cap height", () => {
    for (const file of FONTS) {
      const ys = shapeText([load(file)], "H", 12, 0).contours.flatMap((c) =>
        c.map(([, y]) => y),
      );
      expect(Math.max(...ys), file).toBeCloseTo(12, 1);
    }
  });

  test("reports characters that can't be drawn", () => {
    expect(shapeText(luckiestGuy, "A漢B", 10, 0).missing).toEqual(["漢"]);
  });

  test("falls back on another file of the same typeface", () => {
    const both = [
      ...luckiestGuy,
      parseFont(
        readFileSync(
          "node_modules/@fontsource/luckiest-guy/files/luckiest-guy-latin-ext-400-normal.woff",
        ),
      ),
    ];
    expect(shapeText(luckiestGuy, "Ł", 10, 0).missing).toEqual(["Ł"]);
    expect(shapeText(both, "Łukasz", 10, 0).missing).toEqual([]);
  });

  test("rejects files that aren't usable fonts", () => {
    expect(() => toSfnt(new TextEncoder().encode("wOF2 and so on"))).toThrow(
      /WOFF2/,
    );
    expect(() => toSfnt(new Uint8Array(100))).toThrow(/not a font/);
    expect(() => toSfnt(new Uint8Array())).toThrow(/not a font/);
  });
});

describe("geometry", () => {
  test.each(FONTS)("makes printable parts with %s", (file) => {
    const typeface = [load(file)];
    for (const text of ["Charlie", "Zoë & Jim", "i", "A   B", "8%", "Ooo!"]) {
      const { base, text: letters } = built({ text }, typeface);
      for (const mesh of [base, letters]) {
        expect(openEdges(mesh), text).toBe(0);
      }
      expect(pieces(base), text).toBe(1);
      expect(throughHoles(base), text).toBe(1);
    }
  });

  test("keeps the hole intact all the way round", () => {
    for (let holePosition = 0; holePosition <= 360; holePosition += 5) {
      const { base } = built({ text: "Lily J", holePosition });
      expect(pieces(base), `${holePosition}`).toBe(1);
      expect(throughHoles(base), `${holePosition}`).toBe(1);
      expect(openEdges(base), `${holePosition}`).toBe(0);
    }
  });

  test("puts the hole on the side that was asked for", () => {
    const plain = built({ hasHole: false }).size;
    const left = built({ holePosition: 0 }).size;
    const top = built({ holePosition: 90 }).size;
    expect(left[0]).toBeGreaterThan(plain[0] + 5);
    expect(top[0]).toBeCloseTo(plain[0], 1);
    expect(top[1]).toBeGreaterThan(plain[1] + 2);
  });

  test("sets the text on top of the lower background", () => {
    const model = built({ baseThickness: 2, textThickness: 1.5 });
    expect(heights(model.base)).toEqual([0, 2]);
    expect(heights(model.text)).toEqual([2, 3.5]);
    expect(model.size[2]).toBe(3.5);
  });

  test("can leave the hole out", () => {
    expect(throughHoles(built({ hasHole: false }).base)).toBe(0);
  });

  test("survives extreme settings", () => {
    const extremes: Partial<KeyringShape>[] = [
      { outline: 1, letterSpacing: 6, text: "a b.c" },
      { outline: 8, capHeight: 6, letterSpacing: -2 },
      { holeDiameter: 12, holeWall: 1, capHeight: 6, text: "." },
      { text: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW", capHeight: 40 },
    ];
    for (const options of extremes) {
      const { base } = built(options);
      expect(pieces(base)).toBe(1);
      expect(throughHoles(base)).toBe(1);
      expect(openEdges(base)).toBe(0);
    }
  });

  test("builds nothing from blank text", () => {
    expect(build({ text: "   " })).toBeUndefined();
    expect(build({ text: "" })).toBeUndefined();
  });
});

describe("export", () => {
  test("writes a ZIP with an STL for each colour", () => {
    const model = built({ baseThickness: 2, textThickness: 1.5 });
    const files = unzipSync(toStlZip(model));
    expect(Object.keys(files)).toEqual(["background.stl", "text.stl"]);

    const background = readStl(files["background.stl"]);
    const text = readStl(files["text.stl"]);
    expect(background.count).toBe(model.base.triangles.length / 3);
    expect(text.count).toBe(model.text.triangles.length / 3);
    // They must stay in place relative to each other.
    expect(background.heights).toEqual([0, 2]);
    expect(text.heights).toEqual([2, 3.5]);

    // The enclosed volume is only positive if the triangles face outwards.
    const [x, y] = model.size;
    expect(background.volume).toBeGreaterThan(0.3 * x * y * 2);
    expect(background.volume).toBeLessThan(x * y * 2);
    expect(text.volume).toBeGreaterThan(0.1 * x * y * 1.5);
    expect(text.volume).toBeLessThan(x * y * 1.5);
  });

  test("writes a 3MF with both parts in their colours", () => {
    const model = built();
    const files = unzipSync(to3mf(model, DEFAULT_COLOURS));
    expect(Object.keys(files)).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "3D/3dmodel.model",
    ]);
    const xml = strFromU8(files["3D/3dmodel.model"]);
    expect(xml).toContain('name="Background" displaycolor="#2456D6"');
    expect(xml).toContain('name="Text" displaycolor="#FFD23F"');
    expect(xml.match(/<triangle /g)).toHaveLength(
      (model.base.triangles.length + model.text.triangles.length) / 3,
    );
    expect(xml).not.toMatch(/NaN|undefined/);
  });

  test("names files after the text", () => {
    expect(fileNameFor("Zoë & Jim!", "zip")).toBe("zoe-jim-keyring.zip");
    expect(fileNameFor("♥", "3mf")).toBe("text-keyring.3mf");
  });
});
