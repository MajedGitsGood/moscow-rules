// telemetry.js: privacy-first usage and error tracking, ported from Hall of Mirrors.
//
// OFF UNTIL CONFIGURED: with both values below blank, this file injects nothing external and the game
// stays self-contained; `track()` still exists, so game code can call it either way. Both values are
// public by design (a GoatCounter site code and a Sentry loader key are meant to sit in page source),
// so they are safe to commit. See docs/TELEMETRY.md.
//
// Nothing about the game itself is sent: no orders, no reports, nothing Claude wrote. Just a handful of
// named events (game started, finished, Claude went offline, a JS error).
(function () {
  'use strict';

  var CONFIG = {
    // GoatCounter site code only, -> https://moscow-rules.goatcounter.com
    goatcounterCode: 'moscow-rules',
    // Sentry loader key: the hex in <script src="https://js.sentry-cdn.com/THIS_KEY.min.js">
    sentryLoaderKey: '20218bcaf9d3e7e6147c84179388f25c',
  };

  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var DNT = navigator.doNotTrack === '1' || window.doNotTrack === '1';
  // Local play (npm start) is never counted or reported.
  var analyticsOn = !!CONFIG.goatcounterCode && !DNT && !LOCAL;
  var sentryOn = !!CONFIG.sentryLoaderKey && !LOCAL;
  var gcReady = false;
  var gcQueue = [];

  // GoatCounter: cookie-free page and event counts.
  function initAnalytics() {
    if (!analyticsOn) return;
    window.goatcounter = window.goatcounter || {};
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.setAttribute('data-goatcounter', 'https://' + CONFIG.goatcounterCode + '.goatcounter.com/count');
    s.addEventListener('load', function () { gcReady = true; flushGc(); });
    document.head.appendChild(s);
  }

  function flushGc() {
    if (!gcReady || !window.goatcounter || !window.goatcounter.count) return;
    while (gcQueue.length) window.goatcounter.count(gcQueue.shift());
  }

  // Sentry: crash reports with stack traces, via the no-build loader.
  function initSentry() {
    if (!sentryOn) return;
    window.sentryOnLoad = function () { window.Sentry.init({ sendDefaultPii: false, tracesSampleRate: 0 }); };
    var s = document.createElement('script');
    s.src = 'https://js.sentry-cdn.com/' + CONFIG.sentryLoaderKey + '.min.js';
    s.crossOrigin = 'anonymous';
    document.head.appendChild(s);
  }

  // track(event, props): vendor-agnostic. GoatCounter counts only the event name, so put anything you
  // want to count (like the mode) in the name itself; props ride along as Sentry breadcrumbs.
  function track(event, props) {
    props = props || {};
    if (window.Sentry && window.Sentry.addBreadcrumb) {
      window.Sentry.addBreadcrumb({ category: 'game', message: event, level: 'info', data: props });
    }
    if (analyticsOn) {
      var ev = { path: 'evt/' + event, title: event, event: true };
      if (gcReady && window.goatcounter && window.goatcounter.count) window.goatcounter.count(ev);
      else gcQueue.push(ev);
    }
    if (window.DEBUG) console.log('[track]', event, props);
  }
  window.track = track;

  // Errors also go to analytics as a bare count, so there is bug signal even with Sentry off.
  window.addEventListener('error', function (e) { track('js-error', { msg: (e && e.message) || 'error' }); });
  window.addEventListener('unhandledrejection', function () { track('js-rejection'); });

  initSentry();
  initAnalytics();
})();
