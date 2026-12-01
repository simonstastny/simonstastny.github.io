// Credit line linking back to the homepage, shared by every app on the site.
// Placement is set per page on the script tag:
//   <script defer src="/credit.js" data-place="flow"></script>
//   flow           a quiet line after the page's content (scrolling pages)
//   bottom-left    a small pill pinned to the bottom edge (full-screen apps;
//   bottom-center  pick whichever spot the app's own UI leaves free). Hidden
//   bottom-right   on phones, where every app needs its bottom edge.
// With data-into="<selector>" a flow line goes inside that element instead of
// at the end of <body> (for pages whose content sits in a styled column).
(function () {
  var script = document.currentScript;
  var place = (script && script.dataset.place) || 'flow';
  var into = script && script.dataset.into;

  var css =
    '.site-credit{font:11px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.01em;' +
      'white-space:nowrap;box-sizing:border-box;-webkit-font-smoothing:antialiased}' +
    '.site-credit a{color:inherit;text-decoration:underline;text-decoration-color:currentColor;' +
      'text-underline-offset:2px;text-decoration-thickness:1px}' +
    '.site-credit .part{white-space:nowrap}' +
    '.site-credit .sep{opacity:.5;margin-left:.45em}' +
    // in-flow footer: takes the page's own text colour, just quieter
    '.site-credit.flow{display:block;text-align:center;padding:28px 16px calc(20px + env(safe-area-inset-bottom));' +
      'opacity:.55;white-space:normal}' +
    '.site-credit.flow.inside{padding:12px 8px calc(6px + env(safe-area-inset-bottom))}' +
    // pinned pill for full-screen apps
    '.site-credit.pin{position:fixed;z-index:5;bottom:max(8px,env(safe-area-inset-bottom));padding:3px 9px;' +
      'border-radius:999px;color:#5f5b55;background:rgba(255,255,255,.72);' +
      '-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:0 0 0 1px rgba(0,0,0,.06)}' +
    '.site-credit.bottom-left{left:10px}' +
    '.site-credit.bottom-right{right:10px}' +
    '.site-credit.bottom-center{left:50%;transform:translateX(-50%)}' +
    '@media (prefers-color-scheme:dark){.site-credit.pin{color:#a8a39b;background:rgba(30,31,34,.72);' +
      'box-shadow:0 0 0 1px rgba(255,255,255,.08)}}' +
    '@media (max-width:700px),print{.site-credit.pin{display:none}}';

  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var el = document.createElement(place === 'flow' ? 'footer' : 'div');
  el.className = 'site-credit ' + (place === 'flow' ? 'flow' + (into ? ' inside' : '') : 'pin ' + place);
  // Each part stays on one line; a narrow box wraps only at the separators.
  el.innerHTML =
    '<span class="part">Some rights reserved</span><span class="sep">·</span> ' +
    '<span class="part">Šimon Šťastný</span><span class="sep">·</span> ' +
    '<span class="part"><a href="/">simonstastny.cz</a></span>';
  function host() { return (into && document.querySelector(into)) || document.body; }
  function attach() { var h = host(); if (el.parentNode !== h) h.appendChild(el); }
  attach();

  // Some apps re-render their markup (and the host element) when switching
  // screens; put the line back whenever that knocks it out.
  if (into) new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
})();
