/**
 * Entfernt Kommentare aus den ausgelieferten Dateien (JS, CSS, HTML).
 * Die Quelldateien in src/ behalten ihre Kommentare als Doku.
 *
 * Kein Minifier: Formatierung bleibt erhalten, nur Kommentare und die
 * dadurch entstehenden Leerzeilen verschwinden.
 */

/** Überzählige Leerzeilen und Leerraum am Zeilenende aufräumen. */
function tidy(s) {
  return s
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+/, '');
}

/**
 * JavaScript: kleiner Tokenizer, der Strings, Template-Literale und
 * reguläre Ausdrücke respektiert - z. B. bleibt `//` in 'https://…' erhalten.
 */
export function stripJs(src) {
  let out = '';
  let i = 0;
  let lastSig = ''; // letztes signifikantes Zeichen (für Regex-Erkennung)
  const n = src.length;
  // Nach diesen Zeichen beginnt ein `/` einen regulären Ausdruck
  const REGEX_PREV = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);
  const KEYWORDS_BEFORE_REGEX = /(?:return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/;

  const readString = (q) => {
    let s = src[i++];
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') s += src[i++];
      s += src[i++];
    }
    return s + (src[i++] ?? '');
  };

  const readTemplate = () => {
    let s = src[i++]; // `
    while (i < n && src[i] !== '`') {
      if (src[i] === '\\') {
        s += src[i++] + src[i++];
      } else if (src[i] === '$' && src[i + 1] === '{') {
        s += '${';
        i += 2;
        let depth = 1;
        let inner = '';
        while (i < n && depth > 0) {
          const c = src[i];
          if (c === "'" || c === '"') inner += readString(c);
          else if (c === '`') inner += readTemplate();
          else {
            if (c === '{') depth++;
            if (c === '}') depth--;
            if (depth > 0) inner += c;
            i++;
          }
        }
        s += stripJs(inner) + '}';
      } else s += src[i++];
    }
    return s + (src[i++] ?? '');
  };

  const readRegex = () => {
    let s = src[i++]; // /
    let inClass = false;
    while (i < n) {
      const c = src[i];
      if (c === '\\') {
        s += c + src[i + 1];
        i += 2;
        continue;
      }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      s += c;
      i++;
    }
    s += src[i++] ?? '';
    while (i < n && /[a-z]/i.test(src[i])) s += src[i++]; // Flags
    return s;
  };

  while (i < n) {
    const c = src[i];
    const next = src[i + 1];

    if (c === '/' && next === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (c === "'" || c === '"') {
      out += readString(c);
      lastSig = 'a';
      continue;
    }
    if (c === '`') {
      out += readTemplate();
      lastSig = 'a';
      continue;
    }
    if (c === '/' && (REGEX_PREV.has(lastSig) || KEYWORDS_BEFORE_REGEX.test(out.trimEnd()))) {
      out += readRegex();
      lastSig = 'a';
      continue;
    }
    out += c;
    if (!/\s/.test(c)) lastSig = c;
    i++;
  }
  return tidy(out);
}

/** CSS: Kommentare kommen in unseren Styles nie in Strings vor. */
export function stripCss(src) {
  return tidy(src.replace(/\/\*[\s\S]*?\*\//g, ''));
}

/** HTML: Kommentare außerhalb von <script>/<style> entfernen. */
export function stripHtml(src) {
  return tidy(src.replace(/<!--(?!\[)[\s\S]*?-->/g, ''));
}
