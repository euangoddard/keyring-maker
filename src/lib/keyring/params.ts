/** Everything that affects the shape of the keyring. Lengths are in millimetres. */
export interface KeyringShape {
  text: string;
  /** Height of a capital letter, so fonts stay comparable when switching. */
  capHeight: number;
  /** Extra gap added between letters, on top of the font's own kerning. */
  letterSpacing: number;
  /** How far the background extends past the letters. */
  outline: number;
  baseThickness: number;
  textThickness: number;
  hasHole: boolean;
  holeDiameter: number;
  /** Width of the material around the hole. */
  holeWall: number;
  /** Position around the edge in degrees, clockwise from the left. */
  holePosition: number;
}

export interface KeyringColours {
  text: string;
  base: string;
}

export const MAX_TEXT_LENGTH = 30;

export const DEFAULT_SHAPE: KeyringShape = {
  text: "Charlie",
  capHeight: 16,
  letterSpacing: 0,
  outline: 2.5,
  baseThickness: 3,
  textThickness: 1,
  hasHole: true,
  holeDiameter: 5,
  holeWall: 2.5,
  holePosition: 0,
};

export const DEFAULT_COLOURS: KeyringColours = {
  text: "#ffd23f",
  base: "#2456d6",
};
