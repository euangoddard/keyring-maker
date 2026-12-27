# Keyring maker

A Qwik v2 app that turns text into a 3D-printable keyring (3MF or STL). It's a static site: all generation happens in the browser, and there's no server at runtime. See `README.md` for the features, architecture and deployment.

## Commands

- `npm test`: run the tests. For one test: `npx vitest run -t "kerning"`.
- `npm run build`: check types, lint, and build the static site into `dist`.
- `npm run fmt`: format. CI fails on unformatted code.
- `npm run dev`: development server, without opening a browser.

Before finishing a change, run `npm run fmt`, `npm test` and `npm run build`, which are what CI runs. Pushing to `main` deploys to production.

## Constraints

- **Keep heavy libraries out of the initial load.** `keyring-designer.tsx` imports `engine.ts`, `viewer.ts` and `export.ts` with `import()`, and otherwise only imports their types. HarfBuzz, Manifold and three.js must not run during static generation.
- **Instances of the engine and viewer aren't serialisable**, so wrap them in `noSerialize` before putting them in a signal.
- **Fontsource packages stay on version 5.** Version 6 only ships WOFF2, which HarfBuzz can't read.
- **`harfbuzzjs` and `manifold-3d` stay in `optimizeDeps.exclude`**, as they find their `.wasm` files relative to themselves.
- **Free Manifold objects.** They live in WASM memory and aren't garbage collected. In `geometry.ts`, wrap each new one in `own()`, including intermediate results.
- **`shaping.ts`, `geometry.ts` and `export.ts` must run in Node**, where the tests use them. Keep browser and Vite-only code (`?url` imports, `fetch`) in `engine.ts`, `fonts.ts` and `viewer.ts`.

## Geometry

- Lengths are in millimetres. Z is up, the background sits on z = 0, and the model is centred on x and y.
- Every mesh must be watertight, and the background must be a single piece with exactly one hole through it (or none, if the hole is turned off). The tests check this for each font. Extend them when changing the geometry.
- Both downloads use `base` and `text` as separate parts that touch: the 3MF as two parts of one object, and the ZIP as two STLs. The parts must share an origin, so that slicers line them up.

## Conventions

- British English in the interface, comments and identifiers (`colour`, `centre`).
- Strict TypeScript. Import from `src` with `~/`.
