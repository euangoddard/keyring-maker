import Module, { type ManifoldToplevel } from "manifold-3d";
import wasmUrl from "manifold-3d/manifold.wasm?url";
import { BUNDLED_FONTS } from "./fonts";
import { buildKeyring, type KeyringModel } from "./geometry";
import type { KeyringShape } from "./params";
import { parseFont, shapeText, type Typeface } from "./shaping";

export interface BuildResult {
  model: KeyringModel | undefined;
  missing: string[];
}

/** Turns settings into models, in the browser. Load it lazily: it's large. */
export class KeyringEngine {
  private readonly typefaces = new Map<string, Promise<Typeface>>();

  private constructor(private readonly wasm: ManifoldToplevel) {}

  static async create(): Promise<KeyringEngine> {
    const wasm = await Module({ locateFile: () => wasmUrl });
    wasm.setup();
    return new KeyringEngine(wasm);
  }

  /** Makes a font file from the user's device available under `id`. */
  addFont(id: string, bytes: Uint8Array): void {
    this.typefaces.set(id, Promise.resolve([parseFont(bytes)]));
  }

  async build(fontId: string, shape: KeyringShape): Promise<BuildResult> {
    const typeface = await this.typeface(fontId);
    const { contours, missing } = shapeText(
      typeface,
      shape.text.trim(),
      shape.capHeight,
      shape.letterSpacing,
    );
    return { model: buildKeyring(this.wasm, contours, shape), missing };
  }

  private typeface(id: string): Promise<Typeface> {
    let typeface = this.typefaces.get(id);
    if (!typeface) {
      typeface = download(id);
      this.typefaces.set(id, typeface);
      // Let the next attempt retry, instead of remembering the failure.
      typeface.catch(() => this.typefaces.delete(id));
    }
    return typeface;
  }
}

async function download(id: string): Promise<Typeface> {
  const font = BUNDLED_FONTS.find((f) => f.id === id);
  if (!font) throw new Error(`Unknown font: ${id}`);
  return Promise.all(
    font.urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Couldn't download ${font.name}.`);
      return parseFont(new Uint8Array(await response.arrayBuffer()));
    }),
  );
}
