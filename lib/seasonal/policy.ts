export type SeasonRoute = 'home' | 'gallery' | 'catalog' | 'event' | 'about' | 'account' | 'checkout' | 'ticket' | 'protected';
export const seasonalIntroPaths: readonly string[] = ['/', '/gallery', '/events', '/about'];
export const seasonSessionPrefix = 'agayo:loading-2027-v1:';

export function routePolicy(pathname: string, search = '', view?: string, selected = false, halloween = false) {
  const query = new URLSearchParams(search);
  let path: string;
  try { path = decodeURIComponent(pathname).replace(/\/$/, '') || '/'; } catch { path = ''; }
  let route: SeasonRoute = 'protected';
  if (!query.has('preview') && !/%2f|%5c|\\|\/\//i.test(pathname) && !/[\\\u0000-\u001f]/.test(path) && !path.includes('..')) {
    if (path === '/') route = 'home';
    else if (path === '/gallery') route = 'gallery';
    else if (path === '/events') route = 'catalog';
    else if (path === '/about') route = 'about';
    else if (view === 'account' && ['/profile', '/profile/favorites'].includes(path)) route = 'account';
    else if (view === 'checkout' && (path === '/checkout/success' || /^\/events\/[^/]+\/checkout$/.test(path))) route = 'checkout';
    else if (view === 'ticket' && /^\/tickets\/[^/]+$/.test(path)) route = 'ticket';
    else if (view === 'event' && /^\/events\/[^/]+$/.test(path)) route = 'event';
  }
  const scene = route === 'home' || route === 'gallery';
  const immediate = ['account', 'checkout', 'ticket'].includes(route) || route === 'event' && selected && !halloween;
  return { route, scene, immediate, intro: route !== 'protected' && seasonalIntroPaths.includes(path),
    snow: route !== 'protected' && !['checkout', 'about'].includes(route) && !halloween,
    characters: scene };
}
export function createSession(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  const memory = new Map<string, string>();
  return {
    read(key: string) { try { return storage?.getItem(seasonSessionPrefix + key) === '1' || memory.has(key); } catch { return memory.has(key); } },
    write(key: string) { memory.set(key, '1'); try { storage?.setItem(seasonSessionPrefix + key, '1'); } catch { /* Tab-local fallback. */ } },
  };
}
