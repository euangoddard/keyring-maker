import * as hb from "harfbuzzjs";
import { toSfnt, UnsupportedFontError } from "./sfnt";

export type Point = [number, number];
export type Contour = Point[];

/**
 * A typeface, possibly split over several files that each cover part of the
 * character set. Earlier files win.
 */
export type Typeface = hb.Font[];

export interface ShapedText {
  contours: Contour[];
  /** Characters that the typeface can't draw. They're left out of the contours. */
  missing: string[];
}

/** Largest gap allowed between a curve and its straight-line approximation. */
const CURVE_TOLERANCE_MM = 0.01;

export function parseFont(bytes: Uint8Array): hb.Font {
  const sfnt = toSfnt(bytes);
  // HarfBuzz wants an ArrayBuffer holding the font and nothing else.
  const face = new hb.Face(new hb.Blob(sfnt.slice().buffer as ArrayBuffer));
  const font = new hb.Font(face);
  if (face.collectUnicodes().length === 0) {
    throw new UnsupportedFontError("That font has no usable characters.");
  }
  return font;
}

/** Lays the text out with the font's own kerning and returns outlines in mm. */
export function shapeText(
  typeface: Typeface,
  text: string,
  capHeight: number,
  letterSpacing: number,
): ShapedText {
  const { runs, missing } = splitIntoRuns(typeface, text);
  const contours: Contour[] = [];
  let penX = 0;

  for (const run of runs) {
    const scale = capHeight / capHeightInUnits(run.font);
    const buffer = new hb.Buffer();
    buffer.addText(run.text);
    buffer.guessSegmentProperties();
    hb.shape(run.font, buffer);

    const glyphs = buffer.getGlyphInfos();
    const positions = buffer.getGlyphPositions();
    glyphs.forEach((glyph, i) => {
      const { xAdvance, xOffset, yOffset } = positions[i];
      const x = penX + xOffset * scale;
      const y = yOffset * scale;
      contours.push(
        ...flatten(run.font.glyphToJson(glyph.codepoint), scale, x, y),
      );
      penX += xAdvance * scale;
      // Combining marks have no advance, and must stay on top of their letter.
      if (xAdvance !== 0) penX += letterSpacing;
    });
  }
  return { contours, missing };
}

interface Run {
  font: hb.Font;
  text: string;
}

function splitIntoRuns(typeface: Typeface, text: string) {
  const runs: Run[] = [];
  const missing = new Set<string>();
  for (const char of text.normalize("NFC")) {
    const codePoint = char.codePointAt(0)!;
    const current = runs.at(-1);
    const candidates = current ? [current.font, ...typeface] : typeface;
    const font = candidates.find((f) => f.nominalGlyph(codePoint));
    if (!font) missing.add(char);
    else if (current?.font === font) current.text += char;
    else runs.push({ font, text: char });
  }
  return { runs, missing: [...missing] };
}

function capHeightInUnits(font: hb.Font): number {
  // The extended-Latin files have no "H", but do have accented capitals whose
  // height would mislead, so fall back on a typical proportion instead.
  const glyph = font.nominalGlyph("H".codePointAt(0)!);
  const extents = glyph === undefined ? undefined : font.glyphExtents(glyph);
  return extents?.yBearing || font.face.upem * 0.7;
}

function flatten(
  commands: hb.SvgPathCommand[],
  scale: number,
  dx: number,
  dy: number,
): Contour[] {
  const contours: Contour[] = [];
  let contour: Contour = [];
  const finish = () => {
    if (contour.length > 2) contours.push(contour);
    contour = [];
  };

  for (const { type, values } of commands) {
    const points: Point[] = [];
    for (let i = 0; i < values.length; i += 2) {
      points.push([values[i] * scale + dx, values[i + 1] * scale + dy]);
    }
    if (type === "Z") finish();
    else if (type === "M") {
      finish();
      contour.push(points[0]);
    } else if (type === "L") contour.push(points[0]);
    else contour.push(...flattenCurve([contour.at(-1)!, ...points]));
  }
  finish();
  return contours;
}

/** Points along a quadratic or cubic Bézier, leaving out its start. */
function flattenCurve(controls: Point[]): Point[] {
  // The second differences bound how far the curve strays from its chords.
  const degree = controls.length - 1;
  let bend = 0;
  for (let i = 0; i + 2 < controls.length; i++) {
    const [a, b, c] = controls.slice(i, i + 3);
    bend = Math.max(
      bend,
      Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1]),
    );
  }
  const steps = Math.max(
    1,
    Math.ceil(
      Math.sqrt((degree * (degree - 1) * bend) / (8 * CURVE_TOLERANCE_MM)),
    ),
  );
  return Array.from({ length: steps }, (_, i) =>
    pointOnCurve(controls, (i + 1) / steps),
  );
}

function pointOnCurve(controls: Point[], t: number): Point {
  let points = controls;
  while (points.length > 1) {
    points = points
      .slice(1)
      .map(([x, y], i) => [
        points[i][0] + (x - points[i][0]) * t,
        points[i][1] + (y - points[i][1]) * t,
      ]);
  }
  return points[0];
}
