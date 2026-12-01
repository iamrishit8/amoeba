// Applies the saved theme before the first paint (a classic, blocking script on purpose). Kept out of index.html so a
// strict Content-Security-Policy needs no inline-script exception (docs/DEPLOY.md).
// 'imex-theme' and 'c-ray-theme' are the keys used before the renames (D33, D44).
try {
  var t = localStorage.getItem('amoeba-theme') || localStorage.getItem('imex-theme') || localStorage.getItem('c-ray-theme');
  if (t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark');
} catch (e) {}
