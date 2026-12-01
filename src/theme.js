// Gespeichertes Design (Hell/Dunkel) vor dem ersten Rendern setzen - verhindert Aufblitzen.
// Bewusst als eigene Datei statt inline, damit die Content-Security-Policy keine Inline-Skripte erlauben muss.
try {
  const t = localStorage.getItem('fiv-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {}
