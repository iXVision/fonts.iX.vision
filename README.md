<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://github.com/iXVision.png?size=240" />
  <img src=".github/assets/logo-light.svg" alt="iX Vision" width="96" />
</picture>

# fonts.ix.vision

**Test, compare and pair typefaces - fast, simple, fully self-hosted.**

[![Node](https://img.shields.io/badge/node-%E2%89%A520-0A0E15?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Dependencies](https://img.shields.io/badge/dependencies-0-742EFF?style=flat-square)](package.json)
[![Fonts](https://img.shields.io/badge/fonts-self--hosted-0A0E15?style=flat-square)](#-defining-fonts)

<br />

<img src=".github/assets/screenshot.png" alt="fonts.ix.vision dashboard" width="100%" />

</div>

<br />

## ✦ Features

|                  |                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------- |
| **Compare**      | Every selected font with the same text - type directly into any preview.                   |
| **Detail**       | Axis sliders for variable fonts, waterfall, all weights, glyphs, body text, CSS to copy.   |
| **Pairing**      | Try a headline font and a body font together in a sample article.                         |
| **Share**        | One click copies a link to the exact view - text, size, weight, font selection.            |
| **Self-hosted**  | No requests to Google or any CDN at runtime. Fonts are downloaded once at build time.      |
| **Licenses**     | License texts ship with every font and are collected on `licenses.html`.                   |
| **Light & dark** | Follows the system by default; can be switched manually.                                  |

## ✦ Quick start

```bash
npm run dev     # build + local server on http://localhost:3000, rebuilds on change
npm run build   # production build into dist/
```

No dependencies to install - Node ≥ 20 is all you need.

## ✦ Defining fonts

All fonts live in [`fonts.config.js`](fonts.config.js). For Google fonts, the name is enough:

```js
export default {
  subsets: ['latin', 'latin-ext'],
  fonts: [
    'Roboto',
    'Space Grotesk',
    { family: 'Inter', italic: false }, // with options
  ],
};
```

The build reads the Google Fonts metadata, detects axes (weight, width …) and italics, downloads the woff2 files once into `fonts/<font>/` together with their license, and serves them locally from then on. The dashboard lists fonts alphabetically, so the order in the config doesn't matter.

<details>
<summary><b>Options for Google fonts</b></summary>

<br />

| Option    | Example              | Effect                                   |
| --------- | -------------------- | ---------------------------------------- |
| `subsets` | `['latin']`          | Overrides the global subsets (`'*'` = all) |
| `axes`    | `['wght']`           | Only load these axes (default: all)      |
| `italic`  | `false`              | Don't load italics                       |

</details>

<details>
<summary><b>Custom font files</b></summary>

<br />

Put the files in `custom-fonts/` and reference them:

```js
{
  family: 'My Font',
  category: 'Serif',
  license: 'custom-fonts/OFL.txt', // optional, shown on licenses.html
  files: [
    { src: 'custom-fonts/MyFont-VF.woff2', weight: '100 900' },
    { src: 'custom-fonts/MyFont-Italic-VF.woff2', weight: '100 900', style: 'italic' },
  ],
}
```

Supported formats: `woff2`, `woff`, `ttf`, `otf`.

</details>

## ✦ Commands

| Command                               | What it does                                                 |
| ------------------------------------- | ------------------------------------------------------------ |
| `npm run dev`                         | Builds, serves http://localhost:3000 and rebuilds on changes |
| `npm run build`                       | Builds into `dist/` (downloads missing fonts first)          |
| `npm run fonts`                       | Downloads only new or changed fonts into `fonts/`            |
| `npm run fonts:force`                 | Re-downloads all fonts, e.g. to pick up new versions         |
| `node scripts/fetch-fonts.js --prune` | Deletes folders of fonts that are no longer in the config    |

> [!TIP]
> Commit `fonts/`. That keeps builds reproducible and offline. If a font is missing, the CI build downloads it.

## ✦ Project structure

```
fonts.config.js      font selection
fonts/               downloaded Google fonts (+ font.json and LICENSE.txt per font)
custom-fonts/        your own font files
src/                 dashboard (HTML, CSS, JS, logos, _headers)
scripts/             build, font download, dev server
dist/                build output - a static site you can host anywhere
```

<br />

<div align="center">
<sub>Made by <a href="https://github.com/iXVision">iX Vision</a></sub>
</div>
