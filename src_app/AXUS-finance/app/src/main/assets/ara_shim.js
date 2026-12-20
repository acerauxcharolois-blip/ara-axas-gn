// Émulation minimale de Tampermonkey (GM_*) pour ARA.
(function () {
  'use strict';
  if (window.__araShim) return;
  window.__araShim = true;
  var L = {}, nid = 0;
  function B() { return window.AraBridge; }
  function pj(s) {
    if (s === null || s === undefined) return undefined;
    try { return JSON.parse(s); } catch (e) { return undefined; }
  }
  window.GM_setValue = function (k, v) {
    try { B().setValue(String(k), JSON.stringify(v === undefined ? null : v)); } catch (e) {}
  };
  window.GM_getValue = function (k, d) {
    try {
      var r = B().getValue(String(k));
      if (r === null || r === undefined) return d;
      var v = pj(r);
      return v === undefined ? d : v;
    } catch (e) { return d; }
  };
  window.GM_addValueChangeListener = function (k, cb) {
    var i = ++nid;
    (L[k] = L[k] || {})[i] = cb;
    return i;
  };
  window.GM_removeValueChangeListener = function (i) {
    for (var k in L) delete L[k][i];
  };
  window.__araEmit = function (k, o, n) {
    var m = L[k];
    if (!m) return;
    var ov = pj(o), nv = pj(n);
    for (var i in m) { try { m[i](k, ov, nv, true); } catch (e) {} }
  };
  window.GM_openInTab = function (url) {
    var id = B().openTab(String(url));
    return {
      get closed() { try { return B().isTabClosed(id); } catch (e) { return true; } },
      location: {
        replace: function (u) { B().navigateTab(id, String(u)); },
        assign: function (u) { B().navigateTab(id, String(u)); }
      },
      close: function () { B().closeTab(id); },
      focus: function () {}
    };
  };
  window.close = function () { try { B().closeSelf(); } catch (e) {} };
})();
