/**
 * Fonts shown in the dashboard.
 *
 * Google font: just add its name, e.g. 'Inter'.
 *   Axes (weight, width, italic) are detected automatically. The files are
 *   downloaded from Google once, stored in fonts/ and from then on served
 *   locally only.
 *
 *   Options as an object:
 *   { family: 'Roboto', subsets: ['latin'], axes: ['wght'], italic: false }
 *     subsets - overrides the global subsets
 *     axes    - only load these axes (default: all)
 *     italic  - false = don't load italics
 *
 * Custom font (files live in custom-fonts/):
 *   {
 *     family: 'My Font',
 *     category: 'Sans Serif',
 *     license: 'custom-fonts/OFL.txt', // optional, shown on licenses.html
 *     files: [
 *       { src: 'custom-fonts/MyFont-Regular.woff2', weight: 400 },
 *       { src: 'custom-fonts/MyFont-Italic.woff2', weight: 400, style: 'italic' },
 *       // variable font: specify the weight range
 *       { src: 'custom-fonts/MyFont-VF.woff2', weight: '100 900' },
 *     ],
 *   }
 *
 * Fonts are sorted alphabetically in the dashboard; the order here doesn't matter.
 * After changes: `npm run fonts` (downloads new fonts) or simply `npm run build`.
 */
export default {
  // Character subsets to download ('*' = all)
  subsets: ['latin', 'latin-ext'],

  fonts: [
    'Roboto',
    'Open Sans',
    'Montserrat',
    'Parkinsans',
    'Instrument Sans',
    'Space Grotesk',
    'Source Code Pro',
    'Staatliches',
    'Barlow', // also used for the dashboard UI
  ],
};
