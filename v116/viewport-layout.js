/* V116.1: size the live shell to WebKit's actual visible viewport, never screen.height. */
(function (factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.install(window);
})(function () {
  function measure(view, inner, prior) {
    if (view && Number.isFinite(view.scale) && Math.abs(view.scale - 1) > 0.02 && prior) return prior;
    const h = view && view.height > 0 && Math.abs((view.scale || 1) - 1) <= 0.02 ? view.height : inner.height;
    const w = view && view.width > 0 && Math.abs((view.scale || 1) - 1) <= 0.02 ? view.width : inner.width;
    if (!(h > 0 && w > 0)) return prior || null;
    return { height: h, width: w, top: view && Number.isFinite(view.offsetTop) && Math.abs((view.scale || 1) - 1) <= 0.02 ? Math.max(0, view.offsetTop) : 0 };
  }
  function install(win) {
    const doc = win.document, root = doc.documentElement;
    const debug = new URLSearchParams(win.location.search).get('viewport') === '1';
    let prior = null, frame = 0, probe, info;
    function showDebug(v) {
      if (!debug || !doc.body) return;
      const shell = doc.querySelector('#replay55[data-source="live"]');
      if (!shell || shell.hidden) return;
      if (!probe) {
        probe = doc.createElement('div');
        probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)';
        doc.body.append(probe);
        info = doc.createElement('output');
        info.style.cssText = 'position:absolute;z-index:50;top:115px;left:8px;max-width:calc(100% - 16px);background:#141d1c;color:#c8fa64;font:11px/1.5 monospace;padding:7px;border:1px solid #637f61;border-radius:6px;white-space:pre-wrap;pointer-events:none';
        shell.append(info);
      }
      const r = shell.getBoundingClientRect(), css = win.getComputedStyle(probe);
      const mode = win.navigator.standalone || win.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser';
      const px = n => Math.round(n);
      info.textContent = 'CIS V116.1 | ' + mode + '\nScreen ' + win.screen.width + '×' + win.screen.height +
        ' | Visible ' + px(v.width) + '×' + px(v.height) + '\nShell ' + px(r.width) + '×' + px(r.height) +
        ' | Top/Bottom gap ' + px(r.top - v.top) + '/' + px(v.top + v.height - r.bottom) +
        ' px\nSafe top/bottom ' + css.paddingTop + '/' + css.paddingBottom;
    }
    function update() {
      frame = 0;
      const v = measure(win.visualViewport, {height: win.innerHeight, width: win.innerWidth}, prior);
      if (!v) return;
      if (!prior || v.height !== prior.height || v.width !== prior.width || v.top !== prior.top) {
        root.style.setProperty('--cis-view-height', v.height + 'px');
        root.style.setProperty('--cis-view-width', v.width + 'px');
        root.style.setProperty('--cis-view-top', v.top + 'px');
        prior = v;
      }
      showDebug(v);
    }
    function schedule() { if (!frame) frame = win.requestAnimationFrame(update); }
    update();
    win.addEventListener('resize', schedule, {passive:true});
    win.addEventListener('orientationchange', schedule, {passive:true});
    win.addEventListener('pageshow', schedule, {passive:true});
    win.visualViewport?.addEventListener('resize', schedule, {passive:true});
    win.visualViewport?.addEventListener('scroll', schedule, {passive:true});
    doc.addEventListener('visibilitychange', schedule);
    doc.addEventListener('DOMContentLoaded', schedule, {once:true});
    win.addEventListener('load', schedule, {once:true});
  }
  return {measure, install};
});
