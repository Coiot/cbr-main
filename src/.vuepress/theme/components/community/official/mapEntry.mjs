import { plainClick } from './mapReturn.mjs';

export const mapPath = '/community-tile-map/';
const archive = { label:'Season 5 albums', to:'/albums/s5/' };

export function entryLabel(path) {
  if (path === '/') return 'Back to Home';
  if (path === '/spotlight/') return 'Back to Spotlight';
  if (path.startsWith('/civilizations/')) return 'Back to civilization';
  if (/^\/albums\/[^/]+\/[^/]+\/$/.test(path)) return 'Back to episode';
  if (path.startsWith('/albums/')) return 'Back to albums';
  return 'Back to previous page';
}

export function mapBack(router, state) {
  const entry = state?.cbrMapEntry;
  if (!entry || typeof entry.origin!=='string' || !/^\/(?![\/\\])/.test(entry.origin) || router.resolve(entry.origin).path === mapPath) return archive;
  return { label:entry.label, to:entry.origin, onClick(event) {
    if (plainClick(event) && window.history.state?.back === entry.origin) {
      event.preventDefault();
      router.back();
    }
  }};
}

// Preserve the source URL (including filters) on this history entry only.
// The global Map link opens a new visit; an episode or search link is a detour.
export function installMapNavigation(router) {
  let departure, stop;
  const before = router.beforeEach((to,from) => {
    stop?.();
    departure = {top:window.scrollY, origin:from.fullPath, label:entryLabel(from.path),
      entry:window.history.state?.cbrMapEntry};
  });
  const after = router.afterEach((to,from,failure) => {
    if (failure || !departure) return;
    const {entry,top,origin,label} = departure;
    const state = window.history.state;
    if (to.path === mapPath && !state?.cbrMapEntry) {
      if (from.path === mapPath && entry) router.options.history.replace(to.fullPath,{cbrMapEntry:entry});
      else if (state?.back === origin && (Object.keys(to.query).length || state?.mapQuickJump)) {
        router.options.history.replace(to.fullPath,{cbrMapEntry:{origin,top,label}});
      }
    }
    if (from.path !== mapPath || !entry || to.fullPath !== entry.origin || !entry.top) return;
    // An album, chart or filtered Spotlight feed can arrive after scroll restoration.
    const restore = () => window.scrollTo({top:entry.top,behavior:'instant'});
    if(typeof ResizeObserver==='undefined'){requestAnimationFrame(restore);return;}
    const observer = new ResizeObserver(restore);
    const events = ['wheel','touchstart','keydown','pointerdown'];
    const timer = setTimeout(() => stop?.(), 4000);
    const frame = requestAnimationFrame(() => { observer.observe(document.body); restore(); });
    stop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer.disconnect();
      events.forEach(name => window.removeEventListener(name,stop,true));
      stop = null;
    };
    events.forEach(name => window.addEventListener(name,stop,true));
  });
  return () => { before(); after(); stop?.(); };
}
