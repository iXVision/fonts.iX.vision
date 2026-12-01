// Beim Sprung auf #schrift den passenden Lizenztext aufklappen
const openHash = () => {
  const el = location.hash && document.getElementById(location.hash.slice(1));
  el?.querySelector('details')?.setAttribute('open', '');
};
openHash();
addEventListener('hashchange', openHash);
