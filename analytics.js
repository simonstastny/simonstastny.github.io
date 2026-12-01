// Google Analytics 4, shared by every page on the site.
// Put your measurement ID (Admin → Data streams → your web stream) below.
(function () {
  var MEASUREMENT_ID = 'G-JTB4WR68W9';

  // Stay inert until a real ID is set, and don't count local development.
  if (MEASUREMENT_ID === 'G-XXXXXXXXXX') return;
  if (!/(^|\.)simonstastny\.cz$/.test(location.hostname)) return;

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
  document.head.appendChild(s);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', MEASUREMENT_ID);
})();
