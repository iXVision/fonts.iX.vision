try {
  const t = localStorage.getItem('fiv-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {}
