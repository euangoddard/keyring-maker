import { strToU8, zipSync } from "fflate";
import type { KeyringModel, Mesh } from "./geometry";
import type { KeyringColours } from "./params";

/**
 * ZIP with an STL for each colour, as the format can't carry colour itself.
 * Both share an origin, so slicers line them up when they're imported together.
 */
export function toStlZip({
  base,
  text,
}: KeyringModel): Uint8Array<ArrayBuffer> {
  return zipSync({
    "background.stl": toStl(base),
    "text.stl": toStl(text),
  });
}

function toStl({ positions, triangles }: Mesh): Uint8Array<ArrayBuffer> {
  const count = triangles.length / 3;
  const bytes = new Uint8Array(84 + count * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);

  for (let i = 0; i < count; i++) {
    const [a, b, c] = [0, 1, 2].map((corner) => {
      const vertex = triangles[i * 3 + corner] * 3;
      return positions.subarray(vertex, vertex + 3);
    });
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(...normal) || 1;

    const values = [...normal.map((n) => n / length), ...a, ...b, ...c];
    values.forEach((value, j) =>
      view.setFloat32(84 + i * 50 + j * 4, value, true),
    );
  }
  return bytes;
}

/** 3MF with the base and text as separate coloured parts of one object. */
export function to3mf(
  { base, text, size }: KeyringModel,
  colours: KeyringColours,
): Uint8Array<ArrayBuffer> {
  // Slicers put the origin at the corner of the bed, so keep clear of it.
  const placement = `1 0 0 0 1 0 0 0 1 ${size[0] / 2} ${size[1] / 2} 0`;
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-GB" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<resources>
<basematerials id="1">
<base name="Background" displaycolor="${toSrgb(colours.base)}"/>
<base name="Text" displaycolor="${toSrgb(colours.text)}"/>
</basematerials>
${meshObject(2, "Background", 0, base)}
${meshObject(3, "Text", 1, text)}
<object id="4" name="Keyring" type="model">
<components><component objectid="2"/><component objectid="3"/></components>
</object>
</resources>
<build><item objectid="4" transform="${placement}"/></build>
</model>`;

  return zipSync({
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`,
    ),
    "3D/3dmodel.model": strToU8(model),
  });
}

function meshObject(
  id: number,
  name: string,
  material: number,
  { positions, triangles }: Mesh,
): string {
  const lines = [
    `<object id="${id}" name="${name}" type="model" pid="1" pindex="${material}"><mesh><vertices>`,
  ];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = positions.subarray(i, i + 3);
    lines.push(`<vertex x="${x}" y="${y}" z="${z}"/>`);
  }
  lines.push("</vertices><triangles>");
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = triangles.subarray(i, i + 3);
    lines.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
  }
  lines.push("</triangles></mesh></object>");
  return lines.join("\n");
}

function toSrgb(colour: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(colour)) {
    throw new Error(`Expected a #rrggbb colour, got ${colour}`);
  }
  return colour.toUpperCase();
}

export function fileNameFor(text: string, extension: string): string {
  const slug = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "text"}-keyring.${extension}`;
}
