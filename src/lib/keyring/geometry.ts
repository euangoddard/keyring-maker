import type { CrossSection, Manifold, ManifoldToplevel } from "manifold-3d";
import type { KeyringShape } from "./params";
import type { Contour, Point } from "./shaping";

export interface Mesh {
  /** x, y, z for each vertex, in mm. */
  positions: Float32Array;
  /** Three vertex indices for each triangle, anticlockwise from outside. */
  triangles: Uint32Array;
}

export interface KeyringModel {
  base: Mesh;
  text: Mesh;
  /** Base and text fused into one body, for formats without colour. */
  solid: Mesh;
  /** Width, depth and height in mm. */
  size: [number, number, number];
}

const ROUND = { segments: 64 };
const SIMPLIFY_MM = 0.005;
/** Rounds off the inside corners where letters' outlines meet. */
const NOTCH_RADIUS = 0.6;
/** Same, where the hole's tab meets the background. */
const TAB_FILLET_RADIUS = 1.2;

/** Returns undefined when there is nothing to draw, such as for blank text. */
export function buildKeyring(
  wasm: ManifoldToplevel,
  contours: Contour[],
  shape: KeyringShape,
): KeyringModel | undefined {
  // WASM objects aren't garbage collected, so collect them to free at the end.
  const garbage: { delete(): void }[] = [];
  const own = <T extends { delete(): void }>(object: T): T => {
    garbage.push(object);
    return object;
  };

  try {
    const letters = own(
      own(wasm.CrossSection.nonZero(contours)).simplify(SIMPLIFY_MM),
    );
    if (letters.isEmpty()) return undefined;

    let base = connectedOutline(wasm, own, letters, shape.outline);
    if (shape.hasHole) base = addHole(wasm, own, base, shape);

    const { min, max } = base.bounds();
    const centre: Point = [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2];
    const centredBase = own(base.translate(centre));
    const centredLetters = own(letters.translate(centre));

    const { baseThickness, textThickness } = shape;
    const baseBody = own(centredBase.extrude(baseThickness));
    const textBody = own(
      own(centredLetters.extrude(textThickness)).translate(0, 0, baseThickness),
    );
    // Sink the letters into the base, so that the bodies overlap and fuse
    // rather than merely touch.
    const sunkText = own(
      own(centredLetters.extrude(textThickness + baseThickness / 2)).translate(
        0,
        0,
        baseThickness / 2,
      ),
    );
    const solid = own(baseBody.add(sunkText));

    return {
      base: toMesh(baseBody),
      text: toMesh(textBody),
      solid: toMesh(solid),
      size: [
        max[0] - min[0],
        max[1] - min[1],
        baseThickness + textThickness,
      ],
    };
  } finally {
    garbage.forEach((object) => object.delete());
  }
}

type Own = <T extends { delete(): void }>(object: T) => T;

/**
 * Grows the letters into a background that is always a single piece.
 *
 * Growing further and then shrinking back fills gaps narrower than the extra
 * growth, so widening it bridges word spaces and floating dots or accents.
 */
function connectedOutline(
  wasm: ManifoldToplevel,
  own: Own,
  letters: CrossSection,
  outline: number,
): CrossSection {
  const { min, max } = letters.bounds();
  const furthest = Math.max(max[0] - min[0], max[1] - min[1]);

  for (let extra = NOTCH_RADIUS; extra < furthest; extra *= 1.4) {
    const candidate = close(own, letters, outline, extra);
    if (isSturdy(own, candidate, outline)) {
      return withoutHoles(wasm, own, candidate);
    }
  }
  return own(own(letters.hull()).offset(outline, "Round", 2, ROUND));
}

/** Grows by `growth`, rounding inside corners to `radius`. */
function close(
  own: Own,
  section: CrossSection,
  growth: number,
  radius: number,
): CrossSection {
  const grown = own(
    own(section.offset(growth + radius, "Round", 2, ROUND)).simplify(
      SIMPLIFY_MM,
    ),
  );
  return own(
    own(grown.offset(-radius, "Round", 2, ROUND)).simplify(SIMPLIFY_MM),
  );
}

/** Whether it's one piece with no neck much thinner than the outline allows. */
function isSturdy(own: Own, section: CrossSection, outline: number): boolean {
  const eroded = own(section.offset(-outline * 0.8, "Round", 2, ROUND));
  return eroded.decompose().map(own).length === 1;
}

function withoutHoles(
  wasm: ManifoldToplevel,
  own: Own,
  section: CrossSection,
): CrossSection {
  const outer = section.toPolygons().filter((p) => signedArea(p) > 0);
  return own(wasm.CrossSection.nonZero(outer));
}

function addHole(
  wasm: ManifoldToplevel,
  own: Own,
  base: CrossSection,
  shape: KeyringShape,
): CrossSection {
  const holeRadius = shape.holeDiameter / 2;
  const centre = findHoleCentre(own, base, holeRadius, shape.holePosition);
  const disc = (radius: number) =>
    own(own(wasm.CrossSection.circle(radius, ROUND)).translate(centre));

  const tabbed = own(base.add(disc(holeRadius + shape.holeWall)));
  const filleted = withoutHoles(
    wasm,
    own,
    close(own, tabbed, 0, TAB_FILLET_RADIUS),
  );
  return own(filleted.subtract(disc(holeRadius)));
}

/**
 * Finds where to put the hole so that it just clears the background's edge,
 * leaving the tab around it to overlap the background.
 */
function findHoleCentre(
  own: Own,
  base: CrossSection,
  holeRadius: number,
  position: number,
): Point {
  const hull = own(base.hull()).toPolygons()[0];
  const { point, outward } = pointAroundEdge(hull, position / 360);
  const edges = base.toPolygons();
  const at = (distance: number): Point => [
    point[0] + outward[0] * distance,
    point[1] + outward[1] * distance,
  ];

  // The hull can span a dip in the background, so move in until it's reached.
  let distance = holeRadius;
  for (;;) {
    const gap = distanceToEdge(edges, at(distance)) - holeRadius;
    if (gap < 0.01) return at(distance);
    distance -= gap;
  }
}

/** Walks clockwise around an anticlockwise convex polygon, from its left. */
function pointAroundEdge(
  hull: Contour,
  fraction: number,
): { point: Point; outward: Point } {
  const ys = hull.map(([, y]) => y);
  const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
  const clockwise = [...hull].reverse();
  const sides = clockwise.map((from, i) => {
    const to = clockwise[(i + 1) % clockwise.length];
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const perimeter = sides.reduce((total, { length }) => total + length, 0);

  // Going clockwise, only the left-hand sides go up past the middle.
  let start = 0;
  for (const { from, to, length } of sides) {
    if (from[1] <= middle && to[1] > middle) {
      start += (length * (middle - from[1])) / (to[1] - from[1]);
      break;
    }
    start += length;
  }

  let remaining = (start + fraction * perimeter) % perimeter;
  for (const { from, to, length } of sides) {
    if (length > 0 && remaining <= length) {
      const along: Point = [
        (to[0] - from[0]) / length,
        (to[1] - from[1]) / length,
      ];
      return {
        point: [
          from[0] + along[0] * remaining,
          from[1] + along[1] * remaining,
        ],
        outward: [-along[1], along[0]],
      };
    }
    remaining -= length;
  }
  return { point: clockwise[0], outward: [-1, 0] };
}

function distanceToEdge(polygons: Contour[], [x, y]: Point): number {
  let nearest = Infinity;
  for (const polygon of polygons) {
    polygon.forEach(([ax, ay], i) => {
      const [bx, by] = polygon[(i + 1) % polygon.length];
      const [dx, dy] = [bx - ax, by - ay];
      const lengthSquared = dx * dx + dy * dy || 1;
      const t = ((x - ax) * dx + (y - ay) * dy) / lengthSquared;
      const clamped = Math.min(1, Math.max(0, t));
      nearest = Math.min(
        nearest,
        Math.hypot(ax + dx * clamped - x, ay + dy * clamped - y),
      );
    });
  }
  return nearest;
}

function signedArea(polygon: Contour): number {
  return (
    polygon.reduce((total, [ax, ay], i) => {
      const [bx, by] = polygon[(i + 1) % polygon.length];
      return total + ax * by - bx * ay;
    }, 0) / 2
  );
}

function toMesh(body: Manifold): Mesh {
  const { vertProperties, triVerts, numProp } = body.getMesh();
  if (numProp !== 3) throw new Error(`Expected bare positions, got ${numProp}`);
  // Copy, because these may be views of WASM memory that's about to be freed.
  return { positions: vertProperties.slice(), triangles: triVerts.slice() };
}
