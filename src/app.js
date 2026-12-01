/* fonts.ix.vision - Dashboard */

const DATA = JSON.parse(document.getElementById('font-data').textContent);
const FONTS = DATA.fonts;
const BY_SLUG = new Map(FONTS.map((f) => [f.slug, f]));

const PRESETS = [
  { id: 'pangram', label: 'Pangram', text: 'Sphinx of black quartz, judge my vow.' },
  { id: 'fox', label: 'Quick fox', text: 'The quick brown fox jumps over the lazy dog.' },
  { id: 'headline', label: 'Headline', text: 'See what type can do.' },
  { id: 'alpha', label: 'Alphabet', text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz' },
  { id: 'nums', label: 'Numbers', text: '0123456789 · $1,234.56 · €42 · 3/4 · 98% · +1 (555) 012-3456' },
  {
    id: 'para',
    label: 'Paragraph',
    text: 'Good typography goes unnoticed - it carries the content. Rhythm, texture and spacing decide whether a text is a pleasure to read or tires the eye. So don’t just test headlines; try longer passages at realistic sizes, too.',
  },
];

const DEFAULTS = {
  view: 'compare',
  text: PRESETS[0].text,
  size: 44,
  weight: 400,
  width: 100,
  tracking: 0,
  leading: 1.25,
  italic: 'normal',
  transform: 'none',
  align: 'left',
  fg: null,
  bg: null,
  cols: '1',
  hidden: [],
  detail: FONTS[0]?.slug,
  pairHead: FONTS.find((f) => /display|grotesk/i.test(f.family + f.category))?.slug ?? FONTS[0]?.slug,
  pairBody: FONTS.find((f) => /sans serif/i.test(f.category))?.slug ?? FONTS[0]?.slug,
};

const STORE_KEY = 'fiv-state-v2';
const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

/**
 * Prüft jeden Wert, der von außen kommt (Teilen-Link, localStorage).
 * Ungültiges fällt auf den Standard zurück - so landet nie etwas
 * Unerwartetes in Styles oder im DOM (z. B. `url(...)` als Hintergrund).
 */
const RULES = {
  view: (v) => ['compare', 'detail', 'pair'].includes(v),
  text: (v) => typeof v === 'string',
  size: [8, 200],
  weight: [100, 900],
  width: [75, 100],
  tracking: [-0.1, 0.4],
  leading: [0.8, 2.4],
  italic: (v) => v === 'normal' || v === 'italic',
  transform: (v) => ['none', 'uppercase', 'lowercase', 'capitalize'].includes(v),
  align: (v) => ['left', 'center', 'right'].includes(v),
  fg: (v) => v === null || /^#[0-9a-f]{6}$/i.test(v),
  bg: (v) => v === null || /^#[0-9a-f]{6}$/i.test(v),
  cols: (v) => v === '1' || v === '2',
  hidden: (v) => Array.isArray(v) && v.every((s) => BY_SLUG.has(s)),
  detail: (v) => BY_SLUG.has(v),
  pairHead: (v) => BY_SLUG.has(v),
  pairBody: (v) => BY_SLUG.has(v),
  more: (v) => typeof v === 'boolean',
};

function sanitize(input) {
  const out = { ...DEFAULTS };
  for (const [key, rule] of Object.entries(RULES)) {
    if (!(key in input)) continue;
    const v = input[key];
    if (Array.isArray(rule)) {
      if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.min(rule[1], Math.max(rule[0], v));
    } else if (rule(v)) {
      out[key] = key === 'text' ? v.slice(0, 2000) : v;
    }
  }
  return out;
}

let state = { ...DEFAULTS };
try {
  state = sanitize(JSON.parse(store.get(STORE_KEY) ?? '{}') ?? {});
} catch {}
const hashView = location.hash.slice(1);
if (RULES.view(hashView)) state.view = hashView;

/* ───────── Teilen per Link ─────────
   Kurze Parameter in der URL; nur Werte, die vom Standard abweichen.      */
const SHARE = {
  t: ['text', String],
  s: ['size', Number],
  w: ['weight', Number],
  i: ['italic', (v) => (v === '1' ? 'italic' : 'normal'), (v) => (v === 'italic' ? '1' : null)],
  lh: ['leading', Number],
  ls: ['tracking', Number],
  wd: ['width', Number],
  tt: ['transform', String],
  al: ['align', String],
  fg: ['fg', String],
  bg: ['bg', String],
  d: ['detail', String],
  ph: ['pairHead', String],
  pb: ['pairBody', String],
};

function shareUrl() {
  const p = new URLSearchParams();
  for (const [key, [prop, , out]] of Object.entries(SHARE)) {
    const v = state[prop];
    if (v == null || v === DEFAULTS[prop]) continue;
    const enc = out ? out(v) : String(v);
    if (enc != null) p.set(key, enc);
  }
  // Schriftauswahl nur, wenn nicht alle sichtbar sind
  if (state.hidden.length) p.set('f', visibleFonts().map((f) => f.slug).join(','));
  const q = p.toString();
  return `${location.origin}${location.pathname}${q ? `?${q}` : ''}#${state.view}`;
}

(function readShareUrl() {
  const p = new URLSearchParams(location.search);
  if (![...p.keys()].length) return;
  const next = { ...state };
  for (const [key, [prop, parse]] of Object.entries(SHARE)) {
    if (p.has(key)) next[prop] = parse(p.get(key));
  }
  if (p.has('f')) {
    const show = new Set(p.get('f').split(','));
    next.hidden = FONTS.filter((f) => !show.has(f.slug)).map((f) => f.slug);
  }
  state = sanitize(next);
  // Parameter wieder entfernen - ab jetzt gilt der lokale Zustand
  history.replaceState(null, '', `${location.pathname}${location.hash}`);
})();

const save = () => store.set(STORE_KEY, JSON.stringify(state));

/* ───────── Helfer ───────── */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const ICON = {
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  open: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-8 8M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
};
const icon = (name) => {
  const t = document.createElement('template');
  t.innerHTML = ICON[name];
  return t.content.firstChild;
};

function generic(font) {
  const c = font.category.toLowerCase();
  if (c.includes('mono')) return 'monospace';
  if (c === 'serif') return 'serif';
  if (c.includes('hand')) return 'cursive';
  return 'sans-serif';
}

/** Löst die globalen Einstellungen für eine konkrete Schrift auf. */
function resolve(font, s = state, overrides = {}) {
  const want = overrides.weight ?? s.weight;
  const weight = font.weights
    ? font.weights.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a))
    : clamp(Math.round(want), font.weight.min, font.weight.max);
  const wdth = font.axes.find((a) => a.tag === 'wdth');
  const width = wdth ? clamp(s.width, wdth.min, wdth.max) : null;
  const wantItalic = (overrides.italic ?? s.italic) === 'italic';
  const italic = wantItalic && font.italic;
  return {
    weight,
    width,
    italic,
    missingItalic: wantItalic && !font.italic,
    weightClamped: weight !== Math.round(want),
    style: {
      fontFamily: `'${font.family}', ${generic(font)}`,
      fontWeight: String(weight),
      fontStyle: italic ? 'italic' : 'normal',
      fontStretch: width ? `${width}%` : '',
      letterSpacing: `${s.tracking}em`,
      lineHeight: String(s.leading),
      textTransform: s.transform,
      textAlign: s.align,
    },
  };
}

function cssSnippet(font, r) {
  const lines = [
    `font-family: '${font.family}', ${generic(font)};`,
    `font-weight: ${r.weight};`,
    r.italic && 'font-style: italic;',
    r.width && r.width !== 100 && `font-stretch: ${r.width}%;`,
    `font-size: ${state.size}px;`,
    `line-height: ${state.leading};`,
    state.tracking && `letter-spacing: ${state.tracking}em;`,
    state.transform !== 'none' && `text-transform: ${state.transform};`,
  ].filter(Boolean);
  return lines.join('\n');
}

let fontCss;
async function fontFaceCss(font) {
  fontCss ??= fetch($('link[href^="fonts.css"]').href).then((r) => r.text());
  const css = await fontCss;
  const blocks = css.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  return blocks.filter((b) => b.includes(`font-family: '${font.family}';`)).join('\n');
}

async function copy(text, msg = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    toast('Copy failed');
  }
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
}

const visibleFonts = () => FONTS.filter((f) => !state.hidden.includes(f.slug));

function axisSummary(font) {
  if (!font.variable) return font.weights.join(' · ');
  return font.axes.map((a) => `${a.tag} ${a.min}-${a.max}`).join(' · ');
}

/* ───────── Panel ───────── */

const ranges = {
  size: { fmt: (v) => `${v}px` },
  weight: { fmt: (v) => `${v}` },
  width: { fmt: (v) => `${v}%` },
  tracking: { fmt: (v) => `${(+v).toFixed(3).replace(/\.?0+$/, '') || 0}em` },
  leading: { fmt: (v) => (+v).toFixed(2) },
};

function paintRange(input) {
  const p = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty('--p', `${p}%`);
  const out = input.closest('.control')?.querySelector('output');
  if (out) out.textContent = ranges[input.id].fmt(input.value);
}

function initPanel() {
  const ta = $('#text');
  ta.value = state.text;
  ta.addEventListener('input', () => {
    state.text = ta.value;
    syncPresetChips();
    update({ text: true });
  });

  const presets = $('#presets');
  for (const p of PRESETS) {
    presets.append(
      h(
        'button',
        {
          class: 'chip',
          'data-id': p.id,
          onclick: () => {
            state.text = p.text;
            ta.value = p.text;
            syncPresetChips();
            update({ text: true });
          },
        },
        p.label,
      ),
    );
  }
  syncPresetChips();

  for (const id of Object.keys(ranges)) {
    const input = $(`#${id}`);
    input.value = state[id];
    paintRange(input);
    input.addEventListener('input', () => {
      state[id] = +input.value;
      paintRange(input);
      update();
    });
  }

  for (const id of ['italic', 'transform', 'align']) bindSeg(id);

  // Größen per Klick
  const sizeInput = $('#size');
  const syncSizePresets = () => {
    for (const b of $$('#size-presets button')) b.setAttribute('aria-pressed', String(+b.dataset.v === state.size));
  };
  for (const b of $$('#size-presets button')) {
    b.addEventListener('click', () => {
      state.size = +b.dataset.v;
      sizeInput.value = state.size;
      paintRange(sizeInput);
      syncSizePresets();
      update();
    });
  }
  sizeInput.addEventListener('input', syncSizePresets);
  syncSizePresets();
  initPanel.syncSizePresets = syncSizePresets;

  const more = $('#more');
  more.open = !!state.more;
  more.addEventListener('toggle', () => ((state.more = more.open), save()));

  const fg = $('#fg');
  const bg = $('#bg');
  const autoColors = () => {
    const cs = getComputedStyle(document.documentElement);
    return { fg: cs.getPropertyValue('--text').trim(), bg: cs.getPropertyValue('--surface').trim() };
  };
  const syncColors = () => {
    const a = autoColors();
    fg.value = state.fg ?? a.fg;
    bg.value = state.bg ?? a.bg;
  };
  syncColors();
  fg.addEventListener('input', () => ((state.fg = fg.value), update()));
  bg.addEventListener('input', () => ((state.bg = bg.value), update()));
  $('#reset-colors').addEventListener('click', () => {
    state.fg = state.bg = null;
    syncColors();
    update();
  });
  initPanel.syncColors = syncColors;

  $('#reset').addEventListener('click', () => {
    for (const k of ['size', 'weight', 'width', 'tracking', 'leading', 'italic', 'transform', 'align']) state[k] = DEFAULTS[k];
    for (const id of Object.keys(ranges)) {
      $(`#${id}`).value = state[id];
      paintRange($(`#${id}`));
    }
    for (const id of ['italic', 'transform', 'align']) syncSeg(id);
    initPanel.syncSizePresets?.();
    update();
    toast('Settings reset');
  });

  // Font-Liste
  const list = $('#font-list');
  for (const f of FONTS) {
    const cb = h('input', { type: 'checkbox', 'data-slug': f.slug });
    cb.checked = !state.hidden.includes(f.slug);
    cb.addEventListener('change', () => {
      state.hidden = cb.checked ? state.hidden.filter((s) => s !== f.slug) : [...state.hidden, f.slug];
      update({ fonts: true });
    });
    list.append(
      h(
        'li',
        {},
        h(
          'label',
          { class: 'font-item', 'data-name': f.family.toLowerCase() + ' ' + f.category.toLowerCase() },
          cb,
          h('span', { class: 'fi-name', style: { fontFamily: `'${f.family}', ${generic(f)}` } }, f.family),
          h('span', { class: 'fi-cat' }, f.category),
        ),
      ),
    );
  }
  $('#font-search').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    for (const li of list.children) li.hidden = q && !li.firstChild.dataset.name.includes(q);
  });
  $('#toggle-all').addEventListener('click', () => {
    state.hidden = state.hidden.length ? [] : FONTS.map((f) => f.slug);
    for (const cb of $$('input', list)) cb.checked = !state.hidden.length;
    update({ fonts: true });
  });

  // Mobile
  const panel = $('#panel');
  const toggle = $('#toggle-panel');
  toggle.addEventListener('click', () => {
    const open = panel.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  $('#stage').addEventListener('pointerdown', () => {
    panel.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  });
}

function syncPresetChips() {
  for (const c of $$('#presets .chip')) {
    c.setAttribute('aria-pressed', String(PRESETS.find((p) => p.id === c.dataset.id).text === state.text));
  }
}

function bindSeg(id, onChange = update) {
  const seg = $(`#${id}`);
  for (const b of $$('button', seg)) {
    b.addEventListener('click', () => {
      state[id] = b.dataset.v;
      syncSeg(id);
      onChange();
    });
  }
  syncSeg(id);
}
function syncSeg(id) {
  for (const b of $$(`#${id} button`)) b.setAttribute('aria-pressed', String(b.dataset.v === String(state[id])));
}

/* ───────── Vergleich ───────── */

function renderCompare() {
  const wrap = $('#cards');
  wrap.dataset.cols = state.cols;
  wrap.replaceChildren();
  const fonts = visibleFonts();
  if (!fonts.length) {
    wrap.append(h('div', { class: 'empty' }, 'No font selected - pick at least one on the left.'));
    return;
  }

  fonts.forEach((f, i) => {
    const preview = h('div', {
      class: 'preview',
      contenteditable: 'plaintext-only',
      spellcheck: 'false',
      'data-slug': f.slug,
    });
    preview.textContent = state.text;
    preview.addEventListener('input', () => {
      state.text = preview.innerText;
      $('#text').value = state.text;
      syncPresetChips();
      for (const p of $$('#cards .preview')) if (p !== preview) p.textContent = state.text;
      save();
    });

    const card = h(
      'article',
      { class: 'card', style: { animationDelay: `${i * 30}ms` }, 'data-slug': f.slug },
      h(
        'header',
        { class: 'card-head' },
        h('span', { class: 'card-title' }, f.family),
        h(
          'span',
          { class: 'card-meta', title: axisSummary(f) },
          [f.category, f.variable ? 'Variable' : null, f.source === 'custom' ? 'Custom' : null].filter(Boolean).join(' · '),
        ),
        h('span', { class: 'warn', 'data-warn': '', hidden: true }),
        h(
          'div',
          { class: 'card-actions' },
          h('button', { class: 'mini-btn', title: 'Copy CSS', onclick: () => copy(cssSnippet(f, resolve(f)), 'CSS copied') }, icon('copy'), 'CSS'),
          h(
            'button',
            {
              class: 'mini-btn',
              title: 'Open details',
              onclick: () => {
                state.detail = f.slug;
                setView('detail');
              },
            },
            icon('open'),
            'Details',
          ),
        ),
      ),
      preview,
    );
    wrap.append(card);
  });
  styleCompare();
}

/** Nur Styles aktualisieren - Fokus und Cursor in Vorschauen bleiben erhalten. */
function styleCompare() {
  for (const card of $$('#cards .card')) {
    const f = BY_SLUG.get(card.dataset.slug);
    const r = resolve(f);
    const p = $('.preview', card);
    Object.assign(p.style, r.style, { fontSize: `${state.size}px` });
    const warns = [];
    if (r.missingItalic) warns.push('no italic');
    if (r.weightClamped) warns.push(`weight ${r.weight}`);
    const warn = $('[data-warn]', card);
    warn.hidden = !warns.length;
    warn.textContent = warns.join(' · ');
  }
}

/* ───────── Detail ───────── */

const GLYPHS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÄÖÜäöüßẞÀÉÈÊÇÑØÅÆŒàéèêçñøåæœ.,:;!?¡¿…·\'"«»„“”‚‘’-–—()[]{}/\\|@#&*%‰+−±×÷=≠<>≈~^€$£¥¢©®™§¶†°';
const detailAxes = new Map(); // slug -> {tag: value}
let activeGlyph = 'g';

function renderDetail() {
  const view = $('#view-detail');
  const f = BY_SLUG.get(state.detail) ?? FONTS[0];
  if (!f) return view.replaceChildren(h('div', { class: 'empty' }, 'No fonts configured.'));
  const r = resolve(f);
  const fam = r.style.fontFamily;
  const base = { fontFamily: fam, fontStyle: r.style.fontStyle, fontStretch: r.style.fontStretch };
  const sample = state.text.split('\n')[0] || 'See what type can do.';

  // Auswahl
  const picker = h(
    'div',
    { class: 'detail-picker' },
    FONTS.map((x) =>
      h(
        'button',
        {
          class: 'chip',
          'aria-pressed': String(x.slug === f.slug),
          style: { fontFamily: `'${x.family}', ${generic(x)}` },
          onclick: () => ((state.detail = x.slug), update({ view: true })),
        },
        x.family,
      ),
    ),
  );

  // Hero
  const wght = f.weight;
  const hero = h(
    'section',
    { class: 'hero' },
    h('div', { class: 'hero-aa', style: { ...base, fontWeight: r.weight } }, 'A', h('span', {}, 'a')),
    h(
      'div',
      {},
      h('h1', { style: { ...base, fontWeight: r.weight } }, f.family),
      h('p', { class: 'by' }, f.designers?.length ? `by ${f.designers.join(', ')}` : f.source === 'custom' ? 'Custom font' : ''),
      h(
        'dl',
        { class: 'facts' },
        fact('Category', f.category),
        fact('Type', f.variable ? 'Variable' : 'Static'),
        fact('Weight', wght.min === wght.max ? `${wght.min}` : `${wght.min}-${wght.max}`),
        fact('Italic', f.italic ? 'yes' : 'no'),
        f.axes.length > 0 && fact('Axes', f.axes.map((a) => a.tag).join(', ')),
        fact('Subsets', f.subsets.join(', ')),
        fact('Files', `${f.files} × ${f.source === 'custom' ? 'local' : 'woff2'}`),
        fact('License', f.license ? h('a', { href: `licenses.html#${f.slug}` }, f.license.id ?? f.license.name) : '-'),
      ),
    ),
  );

  // Achsen-Spielwiese (nur variable Schriften)
  let axesBlock = null;
  if (f.variable) {
    const vals = detailAxes.get(f.slug) ?? Object.fromEntries(f.axes.map((a) => [a.tag, a.tag === 'wght' ? r.weight : a.default]));
    detailAxes.set(f.slug, vals);
    const play = h('div', { class: 'axis-play', contenteditable: 'plaintext-only', spellcheck: 'false' }, sample);
    const apply = () => {
      Object.assign(play.style, base, {
        fontVariationSettings: Object.entries(vals)
          .map(([t, v]) => `'${t}' ${v}`)
          .join(', '),
        letterSpacing: `${state.tracking}em`,
        textTransform: state.transform,
      });
    };
    apply();
    const sliders = f.axes.map((a) => {
      const input = h('input', { type: 'range', min: a.min, max: a.max, step: a.max - a.min > 20 ? 1 : 0.1 });
      input.value = vals[a.tag];
      const out = h('output', {}, String(vals[a.tag]));
      const paint = () => {
        input.style.setProperty('--p', `${((input.value - a.min) / (a.max - a.min)) * 100}%`);
        out.textContent = input.value;
      };
      paint();
      input.addEventListener('input', () => {
        vals[a.tag] = +input.value;
        paint();
        apply();
      });
      return h('div', { class: 'control' }, h('label', {}, axisName(a.tag), ' ', h('small', {}, a.tag)), out, input);
    });
    axesBlock = block('Axes', h('div', { class: 'block-body' }, h('div', { class: 'axes' }, sliders), play), h('button', {
      class: 'mini-btn',
      onclick: () => {
        detailAxes.delete(f.slug);
        renderDetail();
      },
    }, 'Reset'));
  }

  // Wasserfall
  const sizes = [12, 14, 16, 20, 24, 32, 40, 48, 64, 80, 96];
  const waterfall = block(
    'Waterfall',
    h(
      'div',
      { class: 'block-body' },
      sizes.map((s) =>
        h('div', { class: 'ladder-row' }, h('span', { class: 'lbl' }, `${s}px`), h('span', { class: 'txt', style: { ...r.style, fontSize: `${s}px`, lineHeight: '1.2' } }, sample)),
      ),
    ),
  );

  // Schnitte
  const weights = f.weights ?? range(Math.ceil(wght.min / 100) * 100, Math.floor(wght.max / 100) * 100, 100);
  const styles = f.italic ? ['normal', 'italic'] : ['normal'];
  const cuts = block(
    'Weights',
    h(
      'div',
      { class: 'block-body' },
      styles.flatMap((st) =>
        weights.map((w) =>
          h(
            'div',
            { class: 'ladder-row' },
            h('span', { class: 'lbl' }, `${w}${st === 'italic' ? ' i' : ''}`),
            h('span', { class: 'txt', style: { ...base, fontWeight: w, fontStyle: st, fontSize: '30px', lineHeight: '1.25', letterSpacing: `${state.tracking}em` } }, sample),
          ),
        ),
      ),
    ),
  );

  // Glyphen
  const big = h('div', { class: 'glyph-big', style: { ...base, fontWeight: r.weight } }, activeGlyph);
  const meta = h('div', { class: 'glyph-meta' });
  const showGlyph = (ch) => {
    activeGlyph = ch;
    big.textContent = ch;
    meta.innerHTML = '';
    meta.append(
      h('div', {}, 'Character ', h('b', {}, ch)),
      h('div', {}, 'Unicode ', h('b', {}, `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)),
      h('div', {}, 'HTML ', h('b', {}, `&#${ch.codePointAt(0)};`)),
    );
    for (const g of $$('.glyph', grid)) g.setAttribute('aria-pressed', String(g.textContent === ch));
  };
  const grid = h(
    'div',
    { class: 'glyphs' },
    [...GLYPHS].map((ch) => h('button', { class: 'glyph', style: { ...base, fontWeight: r.weight }, onclick: () => showGlyph(ch), title: ch }, ch)),
  );
  const glyphs = block('Glyphs', h('div', { class: 'block-body' }, h('div', { class: 'glyph-view' }, big, meta), grid));
  showGlyph(activeGlyph);

  // Fließtext
  const para = PRESETS.find((p) => p.id === 'para').text;
  const paras = block(
    'Body text',
    h(
      'div',
      { class: 'block-body para' },
      [14, 16, 18].map((s) =>
        h('div', {}, h('span', { class: 'lbl' }, `${s}px / ${state.leading < 1.4 ? 1.6 : state.leading}`), h('p', { style: { ...r.style, fontSize: `${s}px`, lineHeight: String(state.leading < 1.4 ? 1.6 : state.leading), textTransform: 'none' } }, para)),
      ),
    ),
  );

  // CSS
  const snippet = cssSnippet(f, r);
  const code = block(
    'CSS',
    h('pre', { class: 'code' }, snippet),
    h(
      'div',
      { class: 'card-actions' },
      h('button', { class: 'mini-btn', onclick: () => copy(snippet, 'CSS copied') }, icon('copy'), 'Properties'),
      h('button', { class: 'mini-btn', onclick: async () => copy(await fontFaceCss(f), '@font-face copied') }, icon('copy'), '@font-face'),
    ),
  );

  view.replaceChildren(...[picker, hero, axesBlock, waterfall, cuts, glyphs, paras, code].filter(Boolean));
}

function fact(k, v) {
  return h('div', {}, h('dt', {}, k), h('dd', {}, v));
}
function block(title, body, action) {
  return h('section', { class: 'block' }, h('div', { class: 'block-head' }, h('h3', {}, title), action), body);
}
function range(a, b, step) {
  const out = [];
  for (let i = a; i <= b; i += step) out.push(i);
  return out;
}
function axisName(tag) {
  return { wght: 'Weight', wdth: 'Width', ital: 'Italic', slnt: 'Slant', opsz: 'Optical size', GRAD: 'Grade' }[tag] ?? tag;
}

/* ───────── Paarung ───────── */

function renderPair() {
  const view = $('#view-pair');
  if (!FONTS.length) return view.replaceChildren(h('div', { class: 'empty' }, 'No fonts configured.'));
  const select = (key, label) => {
    const sel = h(
      'select',
      { onchange: (e) => ((state[key] = e.target.value), update({ view: true })) },
      FONTS.map((f) => h('option', { value: f.slug, selected: f.slug === state[key] }, f.family)),
    );
    return h('label', {}, label, sel);
  };
  const head = BY_SLUG.get(state.pairHead);
  const body = BY_SLUG.get(state.pairBody);
  const rh = resolve(head, state, { weight: Math.max(state.weight, head.weight.min) });
  const rb = resolve(body, state, { weight: 400, italic: 'normal' });
  const H = { fontFamily: rh.style.fontFamily, fontWeight: rh.weight, fontStyle: rh.style.fontStyle, fontStretch: rh.style.fontStretch, letterSpacing: `${state.tracking}em`, textTransform: state.transform };
  const B = { fontFamily: rb.style.fontFamily, fontWeight: rb.weight, fontStretch: rb.style.fontStretch };
  const headline = state.text.split('\n')[0].length < 70 && state.text.trim() ? state.text.split('\n')[0] : 'See what type can do.';

  view.replaceChildren(
    h(
      'div',
      { class: 'pair-controls' },
      select('pairHead', 'Headline'),
      h(
        'button',
        {
          class: 'mini-btn',
          title: 'Swap',
          onclick: () => {
            [state.pairHead, state.pairBody] = [state.pairBody, state.pairHead];
            update({ view: true });
          },
        },
        icon('swap'),
        'Swap',
      ),
      select('pairBody', 'Body text'),
    ),
    h(
      'article',
      { class: 'article', style: { ...B, fontSize: '17px' } },
      h('span', { class: 'eyebrow', style: B }, `${head.family} × ${body.family}`),
      h('h1', { style: H }, headline),
      h('p', { class: 'lead', style: B }, 'A headline sets the tone, the body text keeps the conversation going. This is where you see whether both speak the same language.'),
      h(
        'div',
        { class: 'cols' },
        h('div', {}, h('h2', { style: H }, 'Contrast on purpose'), h('p', {}, 'Good pairings thrive on a clear difference: geometric meets humanist, narrow meets open, loud meets quiet. Fonts that are too similar just look like a mistake.'), h('p', {}, 'Watch the x-height. When both fonts are close, the switch feels harmonious - even if the shapes are very different.')),
        h('div', {}, h('h2', { style: H }, 'Rhythm in the details'), h('p', {}, 'Numerals like 0123456789, punctuation such as “quotes” and ‘apostrophes’, and accents (é à ü ß) quickly show how carefully a typeface is built.'), h('p', {}, 'Skim the text once: if your eye gets stuck, something is off with the spacing or the line height.')),
      ),
      h('blockquote', { style: H }, '“Typography is what language looks like before it is read.”'),
      h('span', { class: 'btn', style: B }, 'Try it now'),
    ),
  );
}

/* ───────── Ansicht & Updates ───────── */

function setView(v) {
  state.view = v;
  history.replaceState(null, '', `#${v}`);
  for (const t of $$('.tabs button')) t.setAttribute('aria-selected', String(t.dataset.view === v));
  for (const s of $$('.view')) s.hidden = s.dataset.view !== v;
  update({ view: true });
  window.scrollTo({ top: 0 });
}

let rafId;
let pending = {};
function update(what = {}) {
  Object.assign(pending, what);
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    const w = pending;
    pending = {};
    const stage = $('#stage');
    stage.style.setProperty('--preview-fg', state.fg ?? '');
    stage.style.setProperty('--preview-bg', state.bg ?? '');
    if (!state.fg) stage.style.removeProperty('--preview-fg');
    if (!state.bg) stage.style.removeProperty('--preview-bg');
    $('#font-count').textContent = `${visibleFonts().length}/${FONTS.length}`;

    if (state.view === 'compare') {
      if (w.fonts || w.view || w.cols || !$('#cards .card, #cards .empty')) renderCompare();
      else {
        if (w.text) for (const p of $$('#cards .preview')) if (p !== document.activeElement) p.textContent = state.text;
        styleCompare();
      }
    } else if (state.view === 'detail') renderDetail();
    else renderPair();
    save();
  });
}

function initChrome() {
  for (const t of $$('.tabs button')) t.addEventListener('click', () => setView(t.dataset.view));
  $$('#columns button').forEach((b) => b.addEventListener('click', () => ((state.cols = b.dataset.v), syncCols())));
  syncCols();

  $('#share').addEventListener('click', () => copy(shareUrl(), 'Link to this view copied'));

  // Design: System (Standard) → Hell → Dunkel → System …
  const themeBtn = $('#toggle-theme');
  const LABEL = { system: 'System', light: 'Light', dark: 'Dark' };
  const applyTheme = (mode) => {
    const root = document.documentElement;
    if (mode === 'system') delete root.dataset.theme;
    else root.dataset.theme = mode;
    themeBtn.title = themeBtn.ariaLabel = `Theme: ${LABEL[mode]}`;
    initPanel.syncColors?.();
  };
  let mode = document.documentElement.dataset.theme ?? 'system';
  applyTheme(mode);
  themeBtn.addEventListener('click', () => {
    mode = { system: 'light', light: 'dark', dark: 'system' }[mode];
    store.set('fiv-theme', mode);
    applyTheme(mode);
    toast(`Theme: ${LABEL[mode]}`);
  });
  // Farbwähler folgen einem Systemwechsel
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => initPanel.syncColors?.());
}
function syncCols() {
  for (const b of $$('#columns button')) b.setAttribute('aria-pressed', String(b.dataset.v === state.cols));
  update({ cols: true });
}

initPanel();
initChrome();
setView(state.view);
