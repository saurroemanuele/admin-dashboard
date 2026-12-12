// Tema del pannello (chiaro, scuro o come il dispositivo), scelto da ognuno nel menu dell'account.
// Gira prima dei fogli di stile, così la pagina non lampeggia in chiaro per chi usa il tema scuro.
(function () {
  var t = 'light';
  try { t = JSON.parse(localStorage.getItem('nf.admin.prefs') || '{}').theme || 'light'; } catch (e) { /* */ }
  if (t === 'auto') t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
})();
