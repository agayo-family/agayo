'use client';

import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { usePathname, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import EntryReveal from '@/components/EntryReveal';
import { afterNewYear, nextSeasonBoundary, seasonConfig, seasonEnabled, type SeasonConfig } from '@/lib/seasonal/config';
import { createSession, routePolicy } from '@/lib/seasonal/policy';
import { SeasonalContext } from './SeasonalCopy';

const LoadingIntro = dynamic(() => import('./LoadingIntro'));
const SnowGlobe = dynamic(() => import('./SeasonalEffects').then(module => module.SnowGlobe));
const SnowAmbient = dynamic(() => import('./SeasonalEffects').then(module => module.SnowAmbient));
const CharacterDiscovery = dynamic(() => import('./SeasonalEffects').then(module => module.CharacterDiscovery));
const fixtureControls = process.env.NEXT_PUBLIC_AGAYO_SEASON_TEST_CONTROLS === '1';

type Phase = 'idle' | 'intro' | 'waiting' | 'globe' | 'replay' | 'done';
type Transition = { finished: Promise<void>; skipTransition: () => void };
const busySelectors = '[role="dialog"],dialog[open],.mobile-menu.is-open,.gallery-lightbox,.halloween-entry';
const editingSelectors = 'input,textarea,select,[contenteditable="true"]';

function isBusy() {
  return Boolean(document.querySelector(busySelectors) || document.activeElement?.matches(editingSelectors));
}

function RouteQuery({ onChange }: { onChange: (query: string) => void }) {
  const query = useSearchParams().toString();
  useLayoutEffect(() => onChange(query), [query, onChange]);
  return null;
}

export default function SeasonalExperience({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [query, setQuery] = useState<string | null>(null);
  const key = path + '?' + (query ?? '');
  const [config, setConfig] = useState<SeasonConfig>(seasonConfig);
  const [now, setNow] = useState(() => Date.now());
  const enabled = seasonEnabled(config, now);
  const [main, setMain] = useState<HTMLElement | null>(null);
  const [reduced, setReduced] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [weak, setWeak] = useState(false);
  const [ready, setReady] = useState(false);
  const [scene, setScene] = useState<{ key: string; phase: Phase }>({ key: '', phase: 'idle' });
  const [active, setActive] = useState(false);
  const [snowSettled, setSnowSettled] = useState(false);
  const [sequence, setSequence] = useState(0);
  const store = useRef<ReturnType<typeof createSession> | null>(null);
  const transition = useRef<Transition | null>(null);
  const committed = useRef(false);
  const seasonalSession = useRef(false);
  const phase = scene.key === key ? scene.phase : 'idle';
  const policy = routePolicy(path, query ?? '?preview', main?.dataset.seasonView, main?.dataset.seasonSelected === 'true', main?.dataset.seasonHalloween === 'true');
  const playing = phase === 'globe' || phase === 'replay';
  const setPhase = useCallback((phase: Phase) => setScene({ key, phase }), [key]);

  useEffect(() => {
    if (!fixtureControls) return;
    const update = (event: Event) => {
      const flags = (event as CustomEvent<Partial<SeasonConfig>>).detail;
      if (flags) setConfig(current => ({ ...current, ...flags }));
    };
    window.addEventListener('agayo:season-config', update);
    return () => window.removeEventListener('agayo:season-config', update);
  }, []);

  useEffect(() => {
    if (!config.enabled) return;
    const syncClock = () => setNow(Date.now());
    const next = nextSeasonBoundary(config, now);
    const timer = Number.isFinite(next) ? window.setTimeout(syncClock, Math.min(2_147_483_647, Math.max(1, next - Date.now()))) : undefined;
    document.addEventListener('visibilitychange', syncClock);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', syncClock); };
  }, [config, now]);

  useLayoutEffect(() => {
    if (!enabled) { setReady(false); return; }
    seasonalSession.current = true;
    if (!store.current) {
      let storage: Storage | undefined;
      try { storage = window.sessionStorage; } catch { /* In-memory session. */ }
      store.current = createSession(storage);
    }
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setReduced(preference.matches);
    const syncVisibility = () => setHidden(document.visibilityState !== 'visible');
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    syncPreference();
    syncVisibility();
    preference.addEventListener('change', syncPreference);
    document.addEventListener('visibilitychange', syncVisibility);
    setWeak((nav.deviceMemory ?? 8) < 4 || navigator.hardwareConcurrency < 4 || Boolean(nav.connection?.saveData));
    setReady(true);
    return () => {
      preference.removeEventListener('change', syncPreference);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [enabled]);

  // Resolve the actual page after Next has rendered it, including async navigation.
  useLayoutEffect(() => {
    const findMain = () => setMain(document.getElementById('main-content'));
    findMain();
    if (!enabled) return;
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof HTMLElement && (node.id === 'main-content' || node.querySelector('#main-content'))))) findMain();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [path, query, enabled]);

  useLayoutEffect(() => {
    if (!ready || !enabled || !main || query === null) { setActive(false); setPhase('idle'); return; }
    const view = routePolicy(path, query, main.dataset.seasonView, main.dataset.seasonSelected === 'true', main.dataset.seasonHalloween === 'true');
    const saved = store.current?.read('active') ?? false;
    setActive(view.immediate || view.scene && (saved || reduced || !config.globe));
    setSnowSettled(false);
    setPhase(!reduced && view.intro && config.intro && !store.current?.read('intro') && !isBusy() ? 'intro' : 'waiting');
    return () => transition.current?.skipTransition();
  }, [path, query, main, enabled, ready, reduced, config.intro, config.globe, setPhase]);

  const themed = enabled && (policy.immediate || policy.scene && active);
  useLayoutEffect(() => {
    if (!main || main.hasAttribute('data-season-preview')) return;
    if (query === null && enabled) return;
    if (themed) main.dataset.season = 'frozen';
    else delete main.dataset.season;
    if (enabled && policy.scene && !reduced && config.globe) main.dataset.seasonScene = 'true';
    else delete main.dataset.seasonScene;
  }, [main, query, enabled, themed, policy.scene, reduced, config.globe]);

  useEffect(() => {
    if (!ready || !enabled || policy.route === 'protected') return;
    const check = () => setBusy(isBusy());
    const recheckAfterFocus = () => queueMicrotask(check);
    check();
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', recheckAfterFocus);
    const observer = new MutationObserver(check);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'class', 'role'] });
    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', recheckAfterFocus);
    };
  }, [enabled, ready, policy.route, key]);

  const finishIntro = useCallback(() => {
    store.current?.write('intro');
    setPhase('waiting');
  }, [setPhase]);

  useEffect(() => {
    if (!enabled || !policy.scene || phase !== 'waiting' || reduced || active || !config.globe || busy || hidden) return;
    performance.mark('s27-main-interactive');
    const timer = window.setTimeout(() => {
      if (isBusy() || document.hidden) return;
      committed.current = false;
      setSequence(value => value + 1);
      setPhase('globe');
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [enabled, policy.scene, phase, reduced, active, config.globe, busy, hidden, setPhase]);

  const commit = useCallback((animated: boolean) => {
    if (committed.current) return;
    committed.current = true;
    store.current?.write('active');
    performance.mark('s27-theme-commit');
    const doc = document as Document & { startViewTransition?: (update: () => void) => Transition };
    if (animated && doc.startViewTransition && !weak && !isBusy() && !document.hidden) {
      const root = document.documentElement;
      root.dataset.s27Wave = 'true';
      const current = doc.startViewTransition(() => flushSync(() => setActive(true)));
      transition.current = current;
      const clear = () => {
        if (transition.current === current) {
          transition.current = null;
          delete root.dataset.s27Wave;
        }
      };
      current.finished.then(clear, clear);
    } else setActive(true);
  }, [weak]);

  useEffect(() => {
    if (playing && (hidden || busy)) {
      commit(false);
      transition.current?.skipTransition();
      setPhase('done');
    }
  }, [playing, hidden, busy, commit, setPhase]);

  useEffect(() => {
    if (!enabled || !config.snow || !policy.snow || policy.scene && !active || hidden || reduced || busy || phase === 'intro' || snowSettled) return;
    const timer = setTimeout(() => setSnowSettled(true), 3000);
    return () => clearTimeout(timer);
  }, [enabled, config.snow, policy.snow, policy.scene, active, hidden, reduced, busy, phase === 'intro', snowSettled]);

  function replay() {
    if (playing || reduced || isBusy()) return;
    committed.current = false;
    setActive(false);
    setSnowSettled(false);
    setSequence(value => value + 1);
    setPhase('replay');
  }

  const canDecorate = enabled && ready && phase !== 'intro' && !busy && !hidden;
  const discovery = policy.characters && config.characters && (!policy.scene || active);
  const replayAvailable = policy.route === 'home' && config.globe && !reduced && (active || phase === 'replay');
  return <SeasonalContext.Provider value={{ active: themed, afterNewYear: afterNewYear(now) }}>
    {(config.enabled || fixtureControls) && <Suspense fallback={null}><RouteQuery onChange={setQuery} /></Suspense>}
    {!enabled && !seasonalSession.current && <EntryReveal />}
    {children}
    {enabled && ready && phase === 'intro' && !reduced && !hidden && <LoadingIntro finish={finishIntro} />}
    {enabled && playing && policy.scene && !reduced && !hidden && !busy &&
      <SnowGlobe key={sequence} onImpact={() => commit(true)} onFinish={() => { commit(false); setPhase('done'); }} />}
    {canDecorate && policy.snow && config.snow && (!policy.scene || active) && !reduced && <SnowAmbient settled={snowSettled} weak={weak} />}
    {main && canDecorate && (discovery || replayAvailable) && createPortal(
      <div className="s27-footer-experience">
        {discovery && <CharacterDiscovery key={key} route={policy.route} />}
        {replayAvailable && <button className="s27-replay" type="button" aria-disabled={playing} onClick={replay}>Повторить трансформацию</button>}
      </div>, main)}
  </SeasonalContext.Provider>;
}
