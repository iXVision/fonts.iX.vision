import { pathToFileURL } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
export const FONTS_DIR = path.join(ROOT, 'fonts');
export const SRC_DIR = path.join(ROOT, 'src');
export const DIST_DIR = path.join(ROOT, 'dist');

export function slugify(name) {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Lädt fonts.config.js und normalisiert alle Einträge. */
export async function loadConfig() {
  const url = pathToFileURL(path.join(ROOT, 'fonts.config.js')).href + `?t=${Date.now()}`;
  const { default: cfg } = await import(url);
  const globalSubsets = cfg.subsets ?? ['latin'];

  const seen = new Set();
  const fonts = (cfg.fonts ?? []).map((entry) => {
    const f = typeof entry === 'string' ? { family: entry } : { ...entry };
    if (!f.family) throw new Error(`Font-Eintrag ohne "family": ${JSON.stringify(entry)}`);
    f.slug = slugify(f.family);
    if (seen.has(f.slug)) throw new Error(`Font doppelt definiert: ${f.family}`);
    seen.add(f.slug);
    f.source = f.files ? 'custom' : 'google';
    f.subsets = f.subsets ?? globalSubsets;
    return f;
  });

  return { fonts };
}
