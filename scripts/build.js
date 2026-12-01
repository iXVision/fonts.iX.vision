#!/usr/bin/env node
/**
 * Baut das Dashboard nach dist/:
 *   - lädt fehlende Schriften (siehe fetch-fonts.js)
 *   - kopiert die Schriftdateien nach dist/fonts/<slug>/
 *   - erzeugt dist/fonts.css (@font-face) und dist/fonts.json (für die App)
 *   - kopiert src/ und versieht Assets mit einem Cache-Hash
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DIST_DIR, FONTS_DIR, SRC_DIR } from './lib/config.js';
import { collectFonts } from './fetch-fonts.js';
import { stripCss, stripHtml, stripJs } from './lib/strip.js';

function fontFaceCss(m) {
  return m.faces
    .map((f) => {
      const lines = [
        `  font-family: '${m.family}';`,
        `  font-style: ${f.style};`,
        `  font-weight: ${f.weight};`,
        f.stretch && `  font-stretch: ${f.stretch};`,
        `  font-display: swap;`,
        `  src: url('fonts/${m.slug}/${f.file}') format('${f.format ?? 'woff2'}');`,
        f.unicodeRange && `  unicode-range: ${f.unicodeRange};`,
      ].filter(Boolean);
      return `@font-face {\n${lines.join('\n')}\n}`;
    })
    .join('\n');
}

/** Kompakte Beschreibung für das Frontend. */
function publicInfo(m) {
  const axes = m.axes ?? [];
  const wght = axes.find((a) => a.tag === 'wght');
  const staticWeights = [...new Set(m.faces.map((f) => Number(f.weight)))].filter(Number.isFinite).sort((a, b) => a - b);
  const files = new Set(m.faces.map((f) => f.file));
  return {
    family: m.family,
    slug: m.slug,
    source: m.source,
    category: m.category,
    designers: m.designers,
    variable: axes.length > 0,
    axes,
    weight: wght ? { min: wght.min, max: wght.max } : { min: staticWeights[0], max: staticWeights.at(-1) },
    weights: wght ? null : staticWeights,
    italic: m.italic,
    subsets: m.subsets,
    files: files.size,
    license: m.license ? { id: m.license.id, name: m.license.name, url: `fonts/${m.slug}/LICENSE.txt` } : null,
  };
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Ein Abschnitt pro Schrift: Name (in der Schrift selbst), Gestalter, Lizenz, Volltext. */
async function licenseSections(manifests) {
  const out = [];
  for (const m of manifests) {
    const text = m.license
      ? await fs.readFile(m.license.srcPath ?? path.join(FONTS_DIR, m.slug, m.license.file), 'utf8')
      : null;
    out.push(`<section class="license" id="${m.slug}">
        <div class="license-head">
          <h2 style="font-family: '${esc(m.family)}'">${esc(m.family)}</h2>
          ${m.designers?.length ? `<span class="muted">by ${esc(m.designers.join(', '))}</span>` : ''}
          <span class="license-name">${m.license ? esc(m.license.name) : 'No license provided'}</span>
        </div>
        ${
          text
            ? `<details>
          <summary>Show license text</summary>
          <pre>${esc(text.trim())}</pre>
          <a class="raw" href="fonts/${m.slug}/LICENSE.txt">Open as text file</a>
        </details>`
            : ''
        }
      </section>`);
  }
  return out.join('\n      ');
}

const hashOf = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);

export async function build({ log = console.log } = {}) {
  const t0 = Date.now();
  log('Schriften:');
  const manifests = await collectFonts({ log });
  // Alphabetisch - gilt für Dashboard, Sidebar, Detailauswahl und Lizenzseite
  manifests.sort((a, b) => a.family.localeCompare(b.family, "en", { sensitivity: "base" }));

  // Windows sperrt Dateien manchmal kurz (Virenscanner, Server) - daher Wiederholungen
  await fs.rm(DIST_DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  await fs.mkdir(DIST_DIR, { recursive: true });

  // Statische Dateien kopieren
  await fs.cp(SRC_DIR, DIST_DIR, { recursive: true });

  // Schriftdateien kopieren
  let bytes = 0;
  for (const m of manifests) {
    const outDir = path.join(DIST_DIR, 'fonts', m.slug);
    await fs.mkdir(outDir, { recursive: true });
    for (const f of m.faces) {
      const from = f.srcPath ?? path.join(FONTS_DIR, m.slug, f.file);
      const to = path.join(outDir, f.file);
      await fs.copyFile(from, to);
      bytes += (await fs.stat(to)).size;
    }
    // Lizenztext liegt neben den Schriftdateien (OFL verlangt, dass er mitgeliefert wird)
    if (m.license) {
      await fs.copyFile(m.license.srcPath ?? path.join(FONTS_DIR, m.slug, m.license.file), path.join(outDir, 'LICENSE.txt'));
    }
  }

  const css = `${manifests.map(fontFaceCss).join('\n')}\n`;
  const json = JSON.stringify({ generatedAt: new Date().toISOString(), fonts: manifests.map(publicInfo) }, null, 2);
  await fs.writeFile(path.join(DIST_DIR, 'fonts.css'), css);
  await fs.writeFile(path.join(DIST_DIR, 'fonts.json'), json);

  // Kommentare aus allen ausgelieferten JS/CSS/HTML-Dateien entfernen
  for (const file of await fs.readdir(DIST_DIR)) {
    const strip = { '.js': stripJs, '.css': stripCss, '.html': stripHtml }[path.extname(file)];
    if (!strip) continue;
    const p = path.join(DIST_DIR, file);
    await fs.writeFile(p, strip(await fs.readFile(p, 'utf8')));
  }

  const indexPath = path.join(DIST_DIR, 'index.html');
  let html = await fs.readFile(indexPath, 'utf8');
  // Schriftdaten direkt einbetten - spart eine Anfrage beim Start
  html = html.replace('/*FONT_DATA*/', json.replace(/</g, '\\u003c'));

  // Cache-Busting: ?v=<hash> an lokale CSS/JS-Referenzen hängen
  const bust = async (h) => {
    for (const file of ['styles.css', 'app.js', 'fonts.css', 'theme.js', 'licenses.js']) {
      const content = await fs.readFile(path.join(DIST_DIR, file), 'utf8');
      h = h.replaceAll(`"${file}"`, `"${file}?v=${hashOf(content)}"`);
    }
    return h;
  };
  await fs.writeFile(indexPath, await bust(html));

  // Lizenzseite
  const licensePath = path.join(DIST_DIR, 'licenses.html');
  const brand = html.match(/<a class="brand"[\s\S]*?<\/a>/)?.[0] ?? '';
  const licenses = (await fs.readFile(licensePath, 'utf8'))
    .replace('{{BRAND}}', brand)
    .replace('{{LICENSES}}', await licenseSections(manifests));
  await fs.writeFile(licensePath, await bust(licenses));

  log(
    `\n✓ Build fertig: ${manifests.length} Schriften, ${(bytes / 1024).toFixed(0)} KB Fonts, ${Date.now() - t0} ms → dist/`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  build().catch((err) => {
    console.error(`\n✗ ${err.message}`);
    process.exit(1);
  });
}
