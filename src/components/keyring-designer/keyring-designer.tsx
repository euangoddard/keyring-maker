import {
  $,
  component$,
  createSignal,
  noSerialize,
  useConstant,
  useSignal,
  useStyles$,
  useVisibleTask$,
  type NoSerialize,
} from "@qwik.dev/core";
import type { KeyringEngine } from "~/lib/keyring/engine";
import { BUNDLED_FONTS } from "~/lib/keyring/fonts";
import {
  DEFAULT_COLOURS,
  DEFAULT_SHAPE,
  MAX_TEXT_LENGTH,
  type KeyringShape,
} from "~/lib/keyring/params";
import type { KeyringViewer, ViewName } from "~/lib/keyring/viewer";
import { ColourField } from "./colour-field";
import styles from "./keyring-designer.css?inline";
import { RangeField } from "./range-field";

const UPLOADED_FONT_ID = "uploaded";

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export const KeyringDesigner = component$(() => {
  useStyles$(styles);

  const shape = useConstant(() => ({
    text: createSignal(DEFAULT_SHAPE.text),
    capHeight: createSignal(DEFAULT_SHAPE.capHeight),
    letterSpacing: createSignal(DEFAULT_SHAPE.letterSpacing),
    outline: createSignal(DEFAULT_SHAPE.outline),
    baseThickness: createSignal(DEFAULT_SHAPE.baseThickness),
    textThickness: createSignal(DEFAULT_SHAPE.textThickness),
    hasHole: createSignal(DEFAULT_SHAPE.hasHole),
    holeDiameter: createSignal(DEFAULT_SHAPE.holeDiameter),
    holeWall: createSignal(DEFAULT_SHAPE.holeWall),
    holePosition: createSignal(DEFAULT_SHAPE.holePosition),
  }));
  const textColour = useSignal(DEFAULT_COLOURS.text);
  const baseColour = useSignal(DEFAULT_COLOURS.base);
  const fontId = useSignal(BUNDLED_FONTS[0].id);
  const uploadedFont = useSignal<{ name: string; version: number }>();

  const canvas = useSignal<HTMLCanvasElement>();
  const engine = useSignal<NoSerialize<KeyringEngine>>();
  const viewer = useSignal<NoSerialize<KeyringViewer>>();

  const size = useSignal<[number, number, number]>();
  const missing = useSignal<string[]>([]);
  const buildError = useSignal("");
  const fontError = useSignal("");
  const previewError = useSignal("");

  const readShape = $((): KeyringShape => ({
    text: shape.text.value,
    capHeight: shape.capHeight.value,
    letterSpacing: shape.letterSpacing.value,
    outline: shape.outline.value,
    baseThickness: shape.baseThickness.value,
    textThickness: shape.textThickness.value,
    hasHole: shape.hasHole.value,
    holeDiameter: shape.holeDiameter.value,
    holeWall: shape.holeWall.value,
    holePosition: shape.holePosition.value,
  }));

  // Load the heavy parts once the page is up.
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async ({ cleanup }) => {
    let disposed = false;
    cleanup(() => {
      disposed = true;
      viewer.value?.dispose();
    });

    const startViewer = async () => {
      const { KeyringViewer } = await import("~/lib/keyring/viewer");
      if (disposed) return;
      try {
        viewer.value = noSerialize(new KeyringViewer(canvas.value!));
      } catch {
        previewError.value =
          "This browser can't show the 3D preview, but downloads still work.";
      }
    };
    const startEngine = async () => {
      const { KeyringEngine } = await import("~/lib/keyring/engine");
      engine.value = noSerialize(await KeyringEngine.create());
    };
    try {
      await Promise.all([startViewer(), startEngine()]);
    } catch (error) {
      buildError.value = `The generator couldn't start. ${messageOf(error)}`;
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async ({ track, cleanup }) => {
    track(() => Object.values(shape).map((signal) => signal.value));
    track(uploadedFont);
    const font = track(fontId);
    const currentEngine = track(engine);
    const currentViewer = track(viewer);
    if (!currentEngine) return;

    let stale = false;
    cleanup(() => {
      stale = true;
    });
    // Sliders fire faster than the screen updates, so skip what won't be seen.
    await new Promise(requestAnimationFrame);
    if (stale) return;

    try {
      const result = await currentEngine.build(font, await readShape());
      if (stale) return;
      currentViewer?.setModel(result.model);
      size.value = result.model?.size;
      missing.value = result.missing;
      buildError.value = "";
    } catch (error) {
      if (stale) return;
      currentViewer?.setModel(undefined);
      size.value = undefined;
      missing.value = [];
      buildError.value = `The keyring couldn't be generated. ${messageOf(error)}`;
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ track }) => {
    const colours = { text: track(textColour), base: track(baseColour) };
    track(viewer)?.setColours(colours);
  });

  const download = $(async (format: "3mf" | "zip") => {
    if (!engine.value) return;
    try {
      // Build afresh, in case the preview hasn't caught up with the settings.
      const current = await readShape();
      const { model } = await engine.value.build(fontId.value, current);
      if (!model) return;
      const { fileNameFor, to3mf, toStlZip } =
        await import("~/lib/keyring/export");
      const bytes =
        format === "zip"
          ? toStlZip(model)
          : to3mf(model, { text: textColour.value, base: baseColour.value });
      const url = URL.createObjectURL(
        new Blob([bytes], {
          type: format === "zip" ? "application/zip" : "model/3mf",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = fileNameFor(current.text, format);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      buildError.value = `The file couldn't be created. ${messageOf(error)}`;
    }
  });

  const uploadFont = $(async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file || !engine.value) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      engine.value.addFont(UPLOADED_FONT_ID, bytes);
      uploadedFont.value = {
        name: file.name,
        version: (uploadedFont.value?.version ?? 0) + 1,
      };
      fontId.value = UPLOADED_FONT_ID;
      fontError.value = "";
    } catch (error) {
      fontError.value = messageOf(error);
    }
    // Otherwise picking the same file again wouldn't fire a change event.
    input.value = "";
  });

  const showView = $((view: ViewName) => viewer.value?.setView(view));

  return (
    <main class="designer">
      <section class="stage" aria-label="Preview">
        <div class="canvas-frame">
          <canvas
            ref={canvas}
            role="img"
            aria-label={`3D preview of a keyring that says ${shape.text.value}`}
          />
        </div>
        {!size.value && (
          <p class="stage-message">
            {buildError.value
              ? "No preview"
              : !engine.value
                ? "Loading the generator…"
                : shape.text.value.trim()
                  ? "Nothing to show yet"
                  : "Type some text to start"}
          </p>
        )}
        <div class="views">
          <button type="button" onClick$={() => showView("angled")}>
            Angled
          </button>
          <button type="button" onClick$={() => showView("top")}>
            From above
          </button>
        </div>
        {size.value && (
          <p class="dimensions">
            {size.value.map((mm) => mm.toFixed(1)).join(" × ")} mm
          </p>
        )}
      </section>

      <form class="controls" preventdefault:submit onSubmit$={() => {}}>
        <header>
          <h1>Keyring maker</h1>
          <p>
            Turn a name or any other text into a two-colour keyring to 3D print.
          </p>
        </header>

        <div class="text-field">
          <label for="keyring-text">Text</label>
          <input
            id="keyring-text"
            type="text"
            autocomplete="off"
            spellcheck={false}
            maxLength={MAX_TEXT_LENGTH}
            value={shape.text.value}
            onInput$={(_, input) => (shape.text.value = input.value)}
          />
        </div>

        <div role="status" class="messages">
          {buildError.value && <p>{buildError.value}</p>}
          {previewError.value && <p>{previewError.value}</p>}
          {missing.value.length > 0 && (
            <p>
              This font doesn't have {missing.value.join(" ")} so it's been left
              out. Try another font.
            </p>
          )}
        </div>

        <fieldset>
          <legend>Colours</legend>
          <div class="colours">
            <ColourField label="Text" value={textColour} />
            <ColourField label="Background" value={baseColour} />
          </div>
          <button
            type="button"
            class="quiet"
            onClick$={() => {
              [textColour.value, baseColour.value] = [
                baseColour.value,
                textColour.value,
              ];
            }}
          >
            Swap colours
          </button>
        </fieldset>

        <fieldset>
          <legend>Font</legend>
          <div class="fonts">
            {BUNDLED_FONTS.map((font) => (
              <label key={font.id} class="font">
                <input
                  type="radio"
                  name="font"
                  value={font.id}
                  checked={fontId.value === font.id}
                  onChange$={() => (fontId.value = font.id)}
                />
                <span
                  style={{
                    fontFamily: `"${font.name}"`,
                    fontWeight: font.weight,
                  }}
                >
                  {font.name}
                </span>
              </label>
            ))}
            {uploadedFont.value && (
              <label class="font">
                <input
                  type="radio"
                  name="font"
                  value={UPLOADED_FONT_ID}
                  checked={fontId.value === UPLOADED_FONT_ID}
                  onChange$={() => (fontId.value = UPLOADED_FONT_ID)}
                />
                <span>{uploadedFont.value.name}</span>
              </label>
            )}
          </div>
          <label class="upload">
            Use your own font (TTF, OTF or WOFF)
            <input
              type="file"
              accept=".ttf,.otf,.woff"
              disabled={!engine.value}
              onChange$={(_, input) => uploadFont(input)}
            />
          </label>
          {fontError.value && (
            <p class="error" role="alert">
              {fontError.value}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>Size</legend>
          <RangeField
            label="Capital letter height"
            value={shape.capHeight}
            min={6}
            max={40}
            step={0.5}
          />
          <RangeField
            label="Extra letter spacing"
            value={shape.letterSpacing}
            min={-2}
            max={6}
            step={0.1}
          />
          <RangeField
            label="Background border"
            value={shape.outline}
            min={1}
            max={8}
            step={0.1}
          />
          <RangeField
            label="Background thickness"
            value={shape.baseThickness}
            min={1}
            max={8}
            step={0.2}
          />
          <RangeField
            label="Text raised by"
            value={shape.textThickness}
            min={0.4}
            max={5}
            step={0.2}
          />
        </fieldset>

        <fieldset>
          <legend>Keyring hole</legend>
          <label class="checkbox">
            <input
              type="checkbox"
              checked={shape.hasHole.value}
              onChange$={(_, input) => (shape.hasHole.value = input.checked)}
            />
            Add a hole
          </label>
          {shape.hasHole.value && (
            <>
              <RangeField
                label="Position around the edge"
                value={shape.holePosition}
                min={0}
                max={360}
                step={1}
                unit="°"
              />
              <RangeField
                label="Hole diameter"
                value={shape.holeDiameter}
                min={2}
                max={12}
                step={0.5}
              />
              <RangeField
                label="Width around the hole"
                value={shape.holeWall}
                min={1}
                max={6}
                step={0.1}
              />
            </>
          )}
        </fieldset>

        <div class="downloads">
          <div class="download-buttons">
            <button
              type="button"
              class="primary"
              disabled={!size.value}
              onClick$={() => download("3mf")}
            >
              Download 3MF
            </button>
            <button
              type="button"
              disabled={!size.value}
              onClick$={() => download("zip")}
            >
              Download STL (ZIP)
            </button>
          </div>
          <p>
            3MF keeps the two colours as separate parts of one file. The ZIP has
            an STL for each colour: import both together, as one object.
          </p>
        </div>
      </form>
    </main>
  );
});
