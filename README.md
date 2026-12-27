# Keyring maker

Turns text into a two-colour, 3D-printable keyring. Type a name, pick a font and colours, check the 3D preview, then download it as a 3MF or a pair of STLs.

Live at [keyring-maker.euans.space](https://keyring-maker.euans.space).

Everything runs in the browser. There is no backend, and neither the text nor any uploaded font leaves the user's device.

## Features

- Text laid out with the font's own kerning, plus adjustable letter spacing
- 12 bundled fonts, or upload a TTF, OTF or WOFF file
- Colour pickers for the text and the background
- Adjustable letter height, border, thicknesses, and hole size and position
- A background that is always one piece, even with spaces, accents and dotted letters

The bundled fonts cover Latin text only. For anything else, such as Japanese, upload a font.

### Which file to download

- **3MF** holds the text and the background as separate coloured parts. Slicers vary in how they read the colours, so you may have to assign filaments yourself.
- **STL** has no colour, so it comes as a ZIP with `background.stl` and `text.stl`. Unzip it and import both files together. In Bambu Studio, answer yes when asked whether to load them as a single object with multiple parts, which keeps them lined up, then assign a filament to each part.

## Development

You need Node.js 24, which is what CI uses.

```shell
npm ci
npm start
```

| Command           | What it does                                                |
| ----------------- | ----------------------------------------------------------- |
| `npm start`       | Runs the development server and opens the browser           |
| `npm test`        | Runs the tests                                              |
| `npm run build`   | Checks types, lints, and builds the static site into `dist` |
| `npm run preview` | Builds for production and serves the result locally         |
| `npm run fmt`     | Formats the code                                            |

## How it works

The app is built with [Qwik](https://qwik.dev). The interface is in `src/components/keyring-designer`, and the generator is in `src/lib/keyring`:

1. `shaping.ts` lays out the text with [HarfBuzz](https://github.com/harfbuzz/harfbuzzjs) and returns the letters' outlines.
2. `geometry.ts` builds the background, hole and raised text with [Manifold](https://github.com/elalish/manifold), which keeps the meshes watertight.
3. `viewer.ts` shows the result with [three.js](https://threejs.org), and `export.ts` writes the files.

### Adding a font

1. Install its Fontsource package at version 5, such as `npm install @fontsource/chewy@5`. Version 6 only ships WOFF2, which HarfBuzz can't read.
2. Add it to `src/lib/keyring/fonts.ts`, and to the list in `keyring.test.ts`.

## Deployment

The site is built with Qwik's static adapter (`adapters/ssg`) and hosted on GitHub Pages. `.github/workflows/ci.yml` tests and builds every pull request, and deploys every push to `main`.

In the repository's **Settings → Pages**, **Source** is **GitHub Actions** and **Custom domain** is `keyring-maker.euans.space`. No `CNAME` file is needed. Cloudflare handles DNS and HTTPS for the domain, so **Enforce HTTPS** is left off in GitHub.

The site has to be served from the root of its domain. If the domain changes, update `src/lib/site.ts` and `public/robots.txt`.
