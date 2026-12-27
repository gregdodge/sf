// Phone menu (hamburger): opens and closes the #bs-navbar dropdown.
// Closes again on a tap outside it, a tap on one of its links, or the Esc key.
// Loaded right after </nav> on every page that has the menu. Looks are in styles.css ("phone menu").
(function () {
  var btn = document.getElementById('nav-toggle');
  var nav = document.getElementById('bs-navbar');
  if (!btn || !nav) return;
  btn.setAttribute('aria-controls', 'bs-navbar');

  function isOpen() { return nav.classList.contains('open'); }
  function setOpen(open) {
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  btn.addEventListener('click', function () { setOpen(!isOpen()); });

  // Capture phase, so taps on the map still count even though Leaflet handles them itself
  document.addEventListener('pointerdown', function (e) {
    if (isOpen() && !nav.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  }, true);

  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) { setOpen(false); btn.focus(); }
  });
})();

// Easter egg: on pages that have a hidden trigger (any element with data-bg-egg), a click turns a
// fun background on or off. It stays that way for that kind of page while the visitor browses in this tab.
// Which background each page gets is in styles.css ("easter egg backgrounds").
// - data-bg-egg (no value) toggles the class "bg-party" on <html>.
// - data-bg-egg="boxes" toggles "bg-boxes" instead, so one page can have several backgrounds.
//   Only one is on at a time: turning one on turns the others off.
// To make a page START with the main background on (and the hidden click turn it off), add
// data-bg-default="on" to that page's <html> tag, e.g. <html class="pg-frozen" lang="en" data-bg-default="on">
(function () {
  var root = document.documentElement;
  var page = (root.className.match(/\bpg-[a-z-]+/) || ['pg'])[0];
  var KEY = 'sf-bg:' + page;
  function cls(name) { return name ? 'bg-' + name : 'bg-party'; }
  var saved = null;
  try { saved = sessionStorage.getItem(KEY); } catch (e) {}
  if (saved === null && root.getAttribute('data-bg-default') === 'on') saved = 'bg-party';
  if (saved && saved !== 'off') root.classList.add(saved);
  document.addEventListener('click', function (e) {
    var egg = e.target.closest && e.target.closest('[data-bg-egg]');
    if (!egg) return;
    e.preventDefault();
    var want = cls(egg.getAttribute('data-bg-egg'));
    var wasOn = root.classList.contains(want);
    root.className = root.className.replace(/\s*\bbg-[a-z]+\b/g, '');   // only one background at a time
    if (!wasOn) root.classList.add(want);
    try { sessionStorage.setItem(KEY, wasOn ? 'off' : want); } catch (e2) {}
  });
})();