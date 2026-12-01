import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { FONTS_DIR } from './config.js';

const METADATA_URL = 'https://fonts.google.com/metadata/fonts';
const CSS_URL = 'https://fonts.googleapis.com/css2';
// Moderner Browser-UA, damit Google woff2 ausliefert
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

let metadataPromise;

async function getMetadata() {
  metadataPromise ??= (async () => {
    const res = await fetch(METADATA_URL);
    if (!res.ok) throw new Error(`Google-Fonts-Metadaten: HTTP ${res.status}`);
    const text = (await res.text()).replace(/^\)\]\}'\s*/, '');
    const data = JSON.parse(text);
    return new Map(data.familyMetadataList.map((f) => [f.family.toLowerCase(), f]));
  })();
  return metadataPromise;
}

/** Google verlangt: Kleinbuchstaben-Achsen alphabetisch, danach Großbuchstaben-Achsen. */
function sortAxes(axes) {
  const lower = axes.filter((a) => a.tag === a.tag.toLowerCase()).sort((a, b) => a.tag.localeCompare(b.tag));
  const upper = axes.filter((a) => a.tag !== a.tag.toLowerCase()).sort((a, b) => a.tag.localeCompare(b.tag));
  return [...lower, ...upper];
}

/** Baut die css2-Anfrage aus den Metadaten und den Optionen aus der Config. */
function buildRequest(font, meta) {
  const variants = Object.keys(meta.fonts);
  const hasItalic = font.italic !== false && variants.some((v) => v.endsWith('i'));
  let axes = meta.axes ?? [];
  if (font.axes) axes = axes.filter((a) => font.axes.includes(a.tag));

  const family = meta.family.replace(/ /g, '+');
  const italics = hasItalic ? [0, 1] : [0];

  if (axes.length) {
    // Variable Schrift: ein Bereich pro Achse
    const sorted = sortAxes(axes);
    const head = [...(hasItalic ? ['ital'] : []), ...sorted.map((a) => a.tag)].join(',');
    const tuples = italics.map((i) =>
      [...(hasItalic ? [i] : []), ...sorted.map((a) => (a.min === a.max ? a.min : `${a.min}..${a.max}`))].join(','),
    );
    return { spec: `${family}:${head}@${tuples.join(';')}`, axes: sorted, hasItalic };
  }

  // Statische Schrift: einzelne Schnitte auflisten
  const weights = [...new Set(variants.map((v) => parseInt(v, 10)))].sort((a, b) => a - b);
  const tuples = [];
  for (const i of italics) {
    for (const w of weights) {
      if (variants.includes(`${w}${i ? 'i' : ''}`)) tuples.push(hasItalic ? `${i},${w}` : `${w}`);
    }
  }
  const head = hasItalic ? 'ital,wght' : 'wght';
  return { spec: `${family}:${head}@${tuples.join(';')}`, axes: [], hasItalic, weights };
}

function parseCss(css) {
  const faces = [];
  const re = /(?:\/\*\s*([^*]+?)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const body = m[2];
    const prop = (name) => body.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();
    const src = body.match(/url\(([^)]+)\)/)?.[1];
    faces.push({
      subset: m[1] ?? 'default',
      style: prop('font-style') ?? 'normal',
      weight: prop('font-weight') ?? '400',
      stretch: prop('font-stretch'),
      unicodeRange: prop('unicode-range'),
      url: src,
    });
  }
  return faces;
}

const exists = (p) => fs.access(p).then(() => true, () => false);

// Lizenztexte liegen im Repo google/fonts unter <lizenz>/<familienname>/
const LICENSE_SOURCES = [
  { dir: 'ofl', file: 'OFL.txt', id: 'OFL-1.1', name: 'SIL Open Font License 1.1' },
  { dir: 'apache', file: 'LICENSE.txt', id: 'Apache-2.0', name: 'Apache License 2.0' },
  { dir: 'ufl', file: 'UFL.txt', id: 'UFL-1.0', name: 'Ubuntu Font Licence 1.0' },
];

/** Lädt den Lizenztext nach fonts/<slug>/LICENSE.txt. Schlägt nie fehl - warnt nur. */
async function fetchLicense(family, dir) {
  const name = family.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const src of LICENSE_SOURCES) {
    const url = `https://raw.githubusercontent.com/google/fonts/main/${src.dir}/${name}/${src.file}`;
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      await fs.writeFile(path.join(dir, 'LICENSE.txt'), await res.text());
      return { id: src.id, name: src.name, file: 'LICENSE.txt', source: url };
    } catch {
      break;
    }
  }
  console.warn(`  ! ${family}: Lizenztext nicht gefunden`);
  return null;
}

/**
 * Lädt eine Google-Schrift nach fonts/<slug>/ - nur wenn sie noch nicht
 * (in dieser Konfiguration) vorhanden ist.
 */
export async function fetchGoogleFont(font, { force = false } = {}) {
  const dir = path.join(FONTS_DIR, font.slug);
  const manifestPath = path.join(dir, 'font.json');
  const requestKey = JSON.stringify({
    family: font.family,
    subsets: font.subsets,
    axes: font.axes ?? null,
    italic: font.italic ?? null,
  });

  if (!force && (await exists(manifestPath))) {
    const old = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    const filesOk = await Promise.all(old.faces.map((f) => exists(path.join(dir, f.file))));
    if (old.requestKey === requestKey && filesOk.every(Boolean)) {
      // Ältere Downloads ohne Lizenz nachrüsten
      if (!old.license || !(await exists(path.join(dir, old.license.file)))) {
        old.license = await fetchLicense(old.family, dir);
        await fs.writeFile(manifestPath, JSON.stringify(old, null, 2) + '\n');
      }
      return { manifest: old, cached: true };
    }
  }

  const metadata = await getMetadata();
  const meta = metadata.get(font.family.toLowerCase());
  if (!meta) throw new Error(`"${font.family}" gibt es nicht bei Google Fonts.`);

  const req = buildRequest(font, meta);
  const url = `${CSS_URL}?family=${req.spec}&display=swap`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${font.family}: CSS-Anfrage fehlgeschlagen (HTTP ${res.status})\n${url}`);
  const css = await res.text();

  const wantAll = font.subsets.includes('*');
  const faces = parseCss(css).filter((f) => wantAll || font.subsets.includes(f.subset));
  if (!faces.length) throw new Error(`${font.family}: keine Dateien für Subsets ${font.subsets.join(', ')}`);

  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });

  for (const face of faces) {
    const r = await fetch(face.url, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`${font.family}: Download fehlgeschlagen ${face.url}`);
    const buf = Buffer.from(await r.arrayBuffer());
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const w = face.weight.replace(/\s+/g, '-');
    face.file = `${font.slug}-${face.subset}-${w}${face.style === 'italic' ? '-italic' : ''}.${hash}.woff2`;
    await fs.writeFile(path.join(dir, face.file), buf);
    delete face.url;
  }

  const manifest = {
    family: meta.family,
    slug: font.slug,
    source: 'google',
    category: meta.category,
    designers: meta.designers ?? [],
    axes: req.axes.map(({ tag, min, max, defaultValue }) => ({ tag, min, max, default: defaultValue })),
    italic: req.hasItalic,
    subsets: [...new Set(faces.map((f) => f.subset))],
    license: await fetchLicense(meta.family, dir),
    requestKey,
    fetchedAt: new Date().toISOString(),
    faces,
  };
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  return { manifest, cached: false };
}
