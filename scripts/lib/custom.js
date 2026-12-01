import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './config.js';

const FORMATS = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' };

/**
 * Erzeugt das Manifest für eine eigene Schrift aus custom-fonts/.
 * Die Dateien werden erst beim Build kopiert.
 */
export async function loadCustomFont(font) {
  const faces = [];
  for (const file of font.files) {
    if (!file.src) throw new Error(`${font.family}: Datei ohne "src"`);
    const abs = path.resolve(ROOT, file.src);
    const buf = await fs.readFile(abs).catch(() => {
      throw new Error(`${font.family}: Datei nicht gefunden: ${file.src}`);
    });
    const ext = path.extname(abs).slice(1).toLowerCase();
    if (!FORMATS[ext]) throw new Error(`${font.family}: Format .${ext} wird nicht unterstützt (woff2, woff, ttf, otf)`);
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const base = path.basename(abs, path.extname(abs));
    faces.push({
      subset: 'custom',
      style: file.style ?? 'normal',
      weight: String(file.weight ?? 400),
      stretch: file.stretch,
      unicodeRange: file.unicodeRange,
      format: FORMATS[ext],
      file: `${base}.${hash}.${ext}`,
      srcPath: abs,
    });
  }

  // Gewichtsbereich ableiten -> als wght-Achse behandeln, wenn variabel
  const weights = faces.flatMap((f) => f.weight.split(/\s+/).map(Number));
  const isVariable = faces.some((f) => f.weight.includes(' '));
  const axes = isVariable
    ? [{ tag: 'wght', min: Math.min(...weights), max: Math.max(...weights), default: 400 }]
    : [];

  // Optional: license: 'custom-fonts/OFL.txt' oder { file: '…', name: 'SIL Open Font License 1.1' }
  let license = null;
  if (font.license) {
    const lic = typeof font.license === 'string' ? { file: font.license } : font.license;
    const abs = path.resolve(ROOT, lic.file);
    await fs.access(abs).catch(() => {
      throw new Error(`${font.family}: Lizenzdatei nicht gefunden: ${lic.file}`);
    });
    license = { id: lic.id ?? null, name: lic.name ?? 'License', file: 'LICENSE.txt', srcPath: abs };
  }

  return {
    family: font.family,
    license,
    slug: font.slug,
    source: 'custom',
    category: font.category ?? 'Custom',
    designers: font.designers ?? [],
    axes: [...axes, ...(font.extraAxes ?? [])],
    italic: faces.some((f) => f.style === 'italic'),
    subsets: ['custom'],
    faces,
  };
}
