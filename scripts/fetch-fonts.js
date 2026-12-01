#!/usr/bin/env node
/**
 * Lädt alle Google-Schriften aus fonts.config.js nach fonts/ und gibt die
 * Manifeste aller Schriften (Google + eigene) zurück.
 *
 *   node scripts/fetch-fonts.js           lädt nur Fehlendes / Geändertes
 *   node scripts/fetch-fonts.js --force   lädt alles neu
 *   node scripts/fetch-fonts.js --prune   entfernt Ordner nicht mehr konfigurierter Schriften
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig, FONTS_DIR } from './lib/config.js';
import { fetchGoogleFont } from './lib/google.js';
import { loadCustomFont } from './lib/custom.js';

export async function collectFonts({ force = false, prune = false, log = console.log } = {}) {
  const { fonts } = await loadConfig();
  await fs.mkdir(FONTS_DIR, { recursive: true });

  const manifests = [];
  for (const font of fonts) {
    if (font.source === 'custom') {
      manifests.push(await loadCustomFont(font));
      log(`  ✓ ${font.family} (eigene Dateien)`);
      continue;
    }
    const { manifest, cached } = await fetchGoogleFont(font, { force });
    manifests.push(manifest);
    log(`  ${cached ? '·' : '↓'} ${manifest.family} - ${manifest.faces.length} Dateien${cached ? ' (vorhanden)' : ''}`);
  }

  if (prune) {
    const keep = new Set(fonts.map((f) => f.slug));
    for (const entry of await fs.readdir(FONTS_DIR, { withFileTypes: true })) {
      if (entry.isDirectory() && !keep.has(entry.name)) {
        await fs.rm(path.join(FONTS_DIR, entry.name), { recursive: true, force: true });
        log(`  ✗ ${entry.name} entfernt`);
      }
    }
  }

  return manifests;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  console.log('Schriften:');
  collectFonts({ force: args.includes('--force'), prune: args.includes('--prune') }).catch((err) => {
    console.error(`\n✗ ${err.message}`);
    process.exit(1);
  });
}
