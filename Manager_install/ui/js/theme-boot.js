// Aplica tema, color de acento y "sin transparencias" guardados antes de pintar la página (script clásico y
// síncrono en <head>, para que no se vea un parpadeo). Los selectores están en LAUNCH PAD → Preferencias (sidebar.js).
// Tema: mfs.theme = auto | light | dark | ink. <html data-theme> lleva SIEMPRE el modo de color efectivo
// (light | dark): en auto se resuelve con el del sistema y se sigue si cambia. Además, <html data-style="editorial">
// marca la estética plana de alto contraste (theme-editorial.css): la usan Claro y Tinta (ink = oscuro editorial);
// Oscuro es el clásico de vidrio y neón, sin data-style.
(function () {
  var root = document.documentElement;
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  // Póster (mode "poster"): variante de Claro (data-theme light + editorial) con data-poster: papel, tinta y
  // magenta fijo, esquinas rectas (theme-poster.css). Mismo lenguaje que el modo Póster del selector Launch Pad.
  window.mfsApplyTheme = function (mode) {
    mode = mode === 'light' || mode === 'dark' || mode === 'ink' || mode === 'poster' ? mode : 'auto';
    var light = mode === 'light' || mode === 'poster' || (mode === 'auto' && !!media && media.matches);
    root.setAttribute('data-theme', light ? 'light' : 'dark');
    root.setAttribute('data-theme-mode', mode);
    if (light || mode === 'ink') root.setAttribute('data-style', 'editorial');
    else root.removeAttribute('data-style');
    if (mode === 'poster') root.setAttribute('data-poster', '');
    else root.removeAttribute('data-poster');
    return mode;
  };
  window.mfsApplyTheme(get('mfs.theme'));
  if (media && media.addEventListener) {
    media.addEventListener('change', function () {
      if (root.getAttribute('data-theme-mode') === 'auto') {
        window.mfsApplyTheme('auto');
        root.dispatchEvent(new CustomEvent('mfs-theme')); // el favicon toma el nuevo acento (favicon.js)
      }
    });
  }
  var accent = get('mfs.accent');
  if (accent && accent !== 'violeta') root.setAttribute('data-accent', accent);
  // Opaco solo si el usuario lo marca: por defecto se conserva siempre el aspecto transparente
  if (get('mfs.solid') === '1') root.setAttribute('data-solid', '');
})();
