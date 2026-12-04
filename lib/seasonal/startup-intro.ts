import { seasonConfig, seasonWindow } from './config';
import { seasonSessionPrefix, seasonalIntroPaths } from './policy';

const startupAttribute = 'data-season-intro-startup';

export const startupIntroCss = `
  .s27-startup-intro { display:none; }
  html[${startupAttribute}="waiting"] { background:#080b12; overflow:hidden; }
  html[${startupAttribute}="waiting"] body > :not(.s27-startup-intro) { display:none !important; }
  html[${startupAttribute}="waiting"] .s27-startup-intro {
    position:fixed; inset:0; display:grid; place-items:center; overflow:hidden;
  }
`;

export function startupIntroScript(config = seasonConfig) {
  const { start, end } = seasonWindow(config);
  if (!config.enabled || !config.intro || !(start < end)) return null;

  const settings = JSON.stringify({
    start: Number.isFinite(start) ? start : null,
    end: Number.isFinite(end) ? end : null,
    routes: seasonalIntroPaths,
    key: seasonSessionPrefix + 'intro',
    attribute: startupAttribute,
  });

  // This inline script must run before the browser can paint the body.
  return `(({ start, end, routes, key, attribute }) => {
    const now = Date.now();
    if ((start !== null && now < start) || (end !== null && now >= end)) return;
    const rawPath = location.pathname;
    if (/%2f|%5c|\\\\|\\/\\//i.test(rawPath)) return;
    let path;
    try { path = decodeURIComponent(rawPath).replace(/\\/$/, '') || '/'; } catch { return; }
    if (!routes.includes(path) || new URLSearchParams(location.search).has('preview')
      || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try { if (sessionStorage.getItem(key) === '1') return; } catch {}

    const root = document.documentElement;
    root.setAttribute(attribute, 'waiting');
    window.setTimeout(() => {
      if (root.getAttribute(attribute) === 'waiting') root.setAttribute(attribute, 'expired');
    }, 12000);
  })(${settings});`;
}

export function releaseStartupIntro() {
  const root = document.documentElement;
  if (root.getAttribute(startupAttribute) === 'waiting') root.removeAttribute(startupAttribute);
}

export function startupIntroHasExpired() {
  return document.documentElement.getAttribute(startupAttribute) === 'expired';
}
