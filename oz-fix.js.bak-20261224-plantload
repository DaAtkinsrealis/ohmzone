// OhmZone readability patch (2026-12-24): fixes e.g. split fragment +
// justified-text rivers on pages already deployed with the old inline
// splitter, without republishing all 532 pages. Source fix lives in
// i18n-build/readability.mjs; this patch becomes a no-op once pages are
// rebuilt with the fixed splitter (no fragments left to merge).
(function () {
  if (window.__ozFix) return; window.__ozFix = 1;
  var st = document.createElement('style');
  st.textContent =
    '.oz-cite-block,.oz-cite-block p,.oz-cite-block li,.oz-split,li>.oz-split-in' +
    '{text-align:left!important;hyphens:none!important}';
  (document.head || document.documentElement).appendChild(st);

  function isFragmentEnd(t) {
    // chunk ends mid-abbreviation: "(e." / "i." / "p." / "p. ex." / "etc."
    return /(?:^|[\s(])[A-Za-zÀ-ÿ]\.$/.test(t) ||
      /\b(?:p\.\s?ex|p\.\s?ej|e\.g|i\.e|etc|vs|No|Fig|approx)\.$/.test(t);
  }
  function isContinuation(t) {
    // next chunk continues the abbreviation/sentence: "g. ..." / "ex. ..." /
    // lowercase or digit start after an abbreviation ending
    return /^[a-zà-ÿ]\.\s/.test(t) || /^(?:ex|ej)\.\s/.test(t) || /^[a-zà-ÿ0-9]/.test(t);
  }
  function mergeGroup(nodes) {
    var changed = true, guard = 0;
    while (changed && guard++ < 50) {
      changed = false;
      var list = nodes();
      for (var i = 0; i + 1 < list.length; i++) {
        var a = list[i], b = list[i + 1];
        if (a.parentNode !== b.parentNode) continue;
        var ta = (a.textContent || '').trim(), tb = (b.textContent || '').trim();
        if (ta && tb && isFragmentEnd(ta) && isContinuation(tb)) {
          // Preserve highlighted ref spans in b by moving its child nodes.
          // "(e." + "g." joins tight; "(p." + "ex." keeps its space.
          if (!/(?:^|[\s(])[A-Za-z]\.$/.test(ta) || !/^[a-z]\.\s/.test(tb)) {
            a.appendChild(document.createTextNode(' '));
          }
          while (b.firstChild) a.appendChild(b.firstChild);
          b.remove();
          changed = true;
          break;
        }
      }
    }
  }
  function run() {
    try {
      mergeGroup(function () {
        return Array.prototype.slice.call(document.querySelectorAll('.oz-split'));
      });
      mergeGroup(function () {
        return Array.prototype.slice.call(document.querySelectorAll('li>.oz-split-in'));
      });
    } catch (e) { /* never break the calculator */ }
  }
  // Inline splitter registers its DOMContentLoaded handler during parsing,
  // before this deferred script runs, so ours runs after the split.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  // Splitter also re-runs on DOM mutations (language switch); re-check after.
  var timer = null;
  new MutationObserver(function () {
    clearTimeout(timer); timer = setTimeout(run, 200);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
