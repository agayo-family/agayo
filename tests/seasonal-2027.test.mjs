import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadTs, loadTsx } from './load-ts.mjs';
import { fixture, actor } from './database-fixture.mjs';
import { configureBuild } from '../scripts/agayo-preview-environment.cjs';

const policyModule = await loadTs('../lib/seasonal/policy.ts');
const configModule = await loadTs('../lib/seasonal/config.ts');
const { routePolicy, createSession } = policyModule;
const { afterNewYear, seasonConfig, seasonEnabled, nextSeasonBoundary } = configModule;

test('the first streaming frame uses the seasonal artwork when the campaign is active', async () => {
  const { default: LoadingArtwork } = await loadTsx('../components/seasonal/LoadingArtwork.tsx');
  const { default: LoadingArt } = await loadTsx('../components/LoadingArt.tsx');
  const renderLoading = async (enabled, intro) => {
    const { default: Loading } = await loadTsx('../app/(landing)/loading.tsx', {
      '@/components/seasonal/LoadingArtwork': LoadingArtwork,
      '@/components/LoadingArt': LoadingArt,
      '@/components/SiteHeader': () => null,
      '@/lib/seasonal/config': { seasonConfig: { intro }, seasonEnabled: () => enabled },
    });
    return renderToStaticMarkup(createElement(Loading));
  };
  const seasonal = await renderLoading(true, true);
  assert.match(seasonal, /data-season-loading="true"/);
  assert.match(seasonal, /Loading<span>\.\.\.<\/span>/);
  assert.doesNotMatch(seasonal, /agayo-loading-orbit/);
  const noIntro = await renderLoading(true, false);
  assert.match(noIntro, /role="status">Загружаем страницу AGAYO/);
  assert.doesNotMatch(noIntro, /s27-intro-title|agayo-loading-orbit/);
  assert.match(await renderLoading(false, false), /agayo-loading-orbit/);
});

test('the first-paint script covers eligible first visits and releases a stalled load', async () => {
  const { startupIntroScript } = await loadTsx('../lib/seasonal/startup-intro.ts', {
    './config': configModule,
    './policy': policyModule,
  });
  const config = { ...seasonConfig, enabled: true, intro: true, startsAt: null, endsAt: null };
  const attribute = 'data-season-intro-startup';
  const now = Date.parse('2026-12-29T18:00:00+03:00');
  function run(url, { seen = false, reduced = false, settings = config } = {}) {
    const root = new Map();
    let expire;
    runInNewContext(startupIntroScript(settings) ?? '', {
      Date: { now: () => now },
      document: { documentElement: { setAttribute: root.set.bind(root), getAttribute: root.get.bind(root) } },
      window: { setTimeout: callback => { expire = callback; } },
      location: new URL(url, 'https://www.agayo.ru'),
      URLSearchParams,
      matchMedia: () => ({ matches: reduced }),
      sessionStorage: { getItem: key => seen && key === policyModule.seasonSessionPrefix + 'intro' ? '1' : null },
    });
    return { root, expire };
  }
  for (const url of ['/', '/gallery/?from=home', '/events', '/about']) {
    const { root, expire } = run(url);
    assert.equal(root.get(attribute), 'waiting', url);
    expire();
    assert.equal(root.get(attribute), 'expired', url);
  }
  const { root, expire } = run('/');
  root.delete(attribute);
  expire();
  assert.equal(root.has(attribute), false);

  for (const [url, options] of [
    ['/', { seen: true }], ['/', { reduced: true }], ['/profile'], ['/events/loading-2027'],
    ['/?preview=admin'], ['/gallery/%2F'], ['/gallery/%5C'], ['/gallery//'], ['/gallery/%E0%A4%A'],
    ['/', { settings: { ...config, enabled: false } }],
    ['/', { settings: { ...config, intro: false } }],
    ['/', { settings: { ...config, startsAt: '2026-12-30T00:00:00+03:00' } }],
    ['/', { settings: { ...config, endsAt: '2026-12-29T18:00:00+03:00' } }],
    ['/', { settings: { ...config, startsAt: '2026-12-28' } }],
  ]) {
    assert.equal(run(url, options).root.has(attribute), false, url);
  }
});

test('route policy permits the scene on home/gallery and verifies server-backed detail routes', () => {
  for (const path of ['/', '/gallery']) {
    assert.deepEqual(routePolicy(path), { route:path === '/' ? 'home' : 'gallery', scene:true, immediate:false, intro:true, snow:true, characters:true });
  }
  for (const [path, view] of [
    ['/profile', 'account'], ['/profile/favorites', 'account'],
    ['/checkout/success', 'checkout'], ['/events/зима/checkout', 'checkout'], ['/tickets/test', 'ticket'],
  ]) {
    assert.equal(routePolicy(path).route, 'protected');
    assert.equal(routePolicy(path, '', view).immediate, true);
    assert.equal(routePolicy(path, '', view).scene, false);
    assert.equal(routePolicy(path, '', view).intro, false);
    if (view === 'checkout') {
      assert.equal(routePolicy(path, '', view).snow, false);
      assert.equal(routePolicy(path, '', view).characters, false);
    }
  }
  assert.equal(routePolicy('/events').characters, false);
  assert.equal(routePolicy('/events').snow, true);
  assert.equal(routePolicy('/about').snow, false);
  assert.equal(routePolicy('/about').characters, false);
  assert.equal(routePolicy('/profile', '', 'account').characters, false);
  assert.equal(routePolicy('/tickets/test', '', 'ticket').characters, false);
  assert.equal(routePolicy('/events/seasonal', '', 'event', true).characters, false);
  assert.equal(routePolicy('/events/%D0%B7%D0%B8%D0%BC%D0%B0', '', 'event', true).immediate, true);
  assert.equal(routePolicy('/events/зима', '', 'event', false).immediate, false);
  assert.equal(routePolicy('/events/halloween', '', 'event', true, true).immediate, false);
  assert.equal(routePolicy('/events/halloween', '', 'event', false, true).snow, false);
});

test('protected and ambiguous routes fail closed even when a page marker is supplied', () => {
  for (const [path, query, view] of [
    ['/gallery', 'preview=admin', ''], ['/profile', 'preview=admin', 'account'],
    ['/events/slug/rules', '', 'event'], ['/legal/offer', '', ''],
    ['/admin-preview', '', ''], ['/admin', '', ''], ['/auth', '', ''],
    ['/api/orders', '', ''], ['/_next/foo', '', ''], ['/profile/missing', '', 'account'],
    ['/gallery/missing', '', ''], ['/events/bad%2fpath', '', 'event'],
    ['/events/%5Cevil', '', 'event'], ['/events/%E0%A4%A', '', 'event'],
    ['/events/a//b', '', 'event'], ['/events/%00', '', 'event'],
  ]) {
    assert.equal(routePolicy(path, query, view, true).route, 'protected', path);
  }
});

test('versioned session values survive a remount; blocked storage has a tab-local fallback', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const session = createSession(storage);
  assert.equal(session.read('intro'), false);
  session.write('active');
  assert.equal(createSession(storage).read('active'), true);
  assert.equal(createSession(storage).read('intro'), false);
  const blocked = createSession({
    getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); },
  });
  blocked.write('intro');
  assert.equal(blocked.read('intro'), true);
  assert.equal(blocked.read('active'), false);
});

test('campaign boundaries use explicit offsets and a Moscow New Year cutoff', () => {
  const config = { ...seasonConfig, enabled: true, startsAt:'2026-12-28T18:00:00+03:00', endsAt:'2027-01-08T00:00:00+03:00' };
  const start = Date.parse(config.startsAt);
  const midnight = Date.parse('2026-12-31T21:00:00Z');
  assert.equal(seasonEnabled(config, start - 1), false);
  assert.equal(seasonEnabled(config, start), true);
  assert.equal(seasonEnabled(config, Date.parse(config.endsAt)), false);
  assert.equal(seasonEnabled({ ...config, startsAt: '2026-12-28' }, start), false);
  assert.equal(seasonEnabled({ ...config, enabled: false }, start), false);
  assert.equal(afterNewYear(midnight - 1), false);
  assert.equal(afterNewYear(midnight), true);
  assert.equal(nextSeasonBoundary(config, start), midnight);
});

test('the production build enables the campaign only on AGAYO and preserves its provider environment', () => {
  const production = {
    VERCEL: '1',
    VERCEL_ENV: 'production',
    VERCEL_PROJECT_PRODUCTION_URL: 'agayo.ru',
    DATABASE_URL: 'postgres://fixture@production.example.test/agayo',
    PAYMENTS_ENABLED: '1',
    AUTH_SECRET: 'production-fixture',
    NEXT_PUBLIC_AGAYO_SEASON_TEST_CONTROLS: '1',
  };
  const enabled = { ...production };
  configureBuild(enabled);
  assert.deepEqual(enabled, { ...production, NEXT_PUBLIC_AGAYO_SEASON: '1', NEXT_PUBLIC_AGAYO_SEASON_TEST_CONTROLS: '0' });
  const rollback = { ...production, NEXT_PUBLIC_AGAYO_SEASON: '0' };
  configureBuild(rollback);
  assert.equal(rollback.NEXT_PUBLIC_AGAYO_SEASON, '0');
  assert.throws(() => configureBuild({ ...production, VERCEL_PROJECT_PRODUCTION_URL: 'agayo-fam.vercel.app' }));
  assert.throws(() => configureBuild({ ...production, AGAYO_PREVIEW_INITIALIZED: '1' }));
  assert.throws(() => configureBuild({ ...production, AGAYO_PREVIEW_DB_HOST: 'production-pooler.example.test' }));
});

test('the production campaign selects Loading 2027 without reading or editing seasonal database settings', async t => {
  const previous = process.env.VERCEL_ENV;
  const editor = process.env.AGAYO_SEASON_EVENT_EDITOR;
  process.env.VERCEL_ENV = 'production';
  process.env.AGAYO_SEASON_EVENT_EDITOR = '1';
  t.after(() => {
    if (previous === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = previous;
    if (editor === undefined) delete process.env.AGAYO_SEASON_EVENT_EDITOR; else process.env.AGAYO_SEASON_EVENT_EDITOR = editor;
  });
  const { isSelectedSeasonalEvent, seasonalEventEditorEnabled } = await loadTsx('../lib/server/seasonal-event.ts', {
    './admin': {}, './db': { db: () => { throw new Error('Production selection must not query its database'); } },
    '../event-presentation': {}, '../seasonal/config': { seasonEnabled: () => true },
  });
  assert.equal(seasonalEventEditorEnabled(), false);
  assert.equal(await isSelectedSeasonalEvent({ slug:'loading-2027', status:'published' }), true);
  assert.equal(await isSelectedSeasonalEvent({ slug:'loading-2027', status:'draft' }), false);
  assert.equal(await isSelectedSeasonalEvent({ slug:'regular-event', status:'published' }), false);
});

test('the PostgreSQL singleton refuses stale or unconfirmed selection and rolls back with the event', async t => {
  const original = process.env.AGAYO_SEASON_EVENT_EDITOR;
  process.env.AGAYO_SEASON_EVENT_EDITOR = '1';
  t.after(() => {
    if (original === undefined) delete process.env.AGAYO_SEASON_EVENT_EDITOR;
    else process.env.AGAYO_SEASON_EVENT_EDITOR = original;
  });
  const { pg, sql } = await fixture({ guests: 0 });
  t.after(() => pg.close());
  class AdminAccessError extends Error { constructor(message, status) { super(message); this.status = status; } }
  const owner = { userId:actor, allEvents:true, role:'owner', permissions:[] };
  const scoped = { userId:actor, allEvents:false, role:'organizer', permissions:['manage_events'] };
  const { applySeasonalSelection, readSeasonalSelection, parseSeasonalChange } = await loadTsx('../lib/server/seasonal-event.ts', {
    './admin': { AdminAccessError, hasPermission: (access, permission) => access.role === 'owner' || access.permissions.includes(permission) },
    './db': { db: () => sql }, '../event-presentation': await loadTs('../lib/event-presentation.ts'),
    '../seasonal/config': { seasonEnabled: () => true },
  });
  const req = new Request('http://localhost/api/admin/events', { headers: { origin:'http://localhost' } });
  const initial = { enabled:true, expectedVersion:1, expectedEventId:null, replace:false };
  assert.equal(await readSeasonalSelection(sql, owner), null);
  await pg.exec(await readFile(new URL('../planning/020_seasonal_event_selection.sql', import.meta.url), 'utf8'));
  const [first, second] = await sql`INSERT INTO events(slug,title,starts_at) VALUES
    ('season-one','Один',now()), ('season-two','Два',now()) RETURNING id`;
  assert.deepEqual(await readSeasonalSelection(sql, owner), { version:1, event:null });
  assert.equal(await readSeasonalSelection(sql, scoped), null);
  assert.throws(() => parseSeasonalChange(req, initial, scoped), { status:403 });
  assert.throws(() => parseSeasonalChange(new Request(req.url), initial, owner), { status:403 });
  assert.throws(() => parseSeasonalChange(req, { ...initial, enabled:'true' }, owner), { status:400 });
  const loopback = new Request('http://localhost:3037/api/admin/events', { headers: { host:'127.0.0.1:3037', origin:'http://127.0.0.1:3037' } });
  assert.deepEqual(parseSeasonalChange(loopback, initial, owner), initial);
  const change = parseSeasonalChange(req, initial, owner);
  const attempts = await Promise.allSettled([first,second].map(event => sql.begin(tx => applySeasonalSelection(tx, event.id, owner, change))));
  assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(attempts.find(result => result.status === 'rejected').reason.status, 409);
  const selected = await readSeasonalSelection(sql, owner);
  const other = selected.event.id === first.id ? second : first;
  const replace = { ...change, expectedEventId:selected.event.id, expectedVersion:selected.version };
  await assert.rejects(sql.begin(tx => applySeasonalSelection(tx, other.id, owner, replace)), { status:409 });
  await assert.rejects(sql.begin(async tx => {
    await applySeasonalSelection(tx, other.id, owner, { ...replace, replace:true });
    throw new Error('Synthetic save error');
  }), /Synthetic save error/);
  assert.deepEqual(await readSeasonalSelection(sql, owner), selected);
  await sql.begin(tx => applySeasonalSelection(tx, other.id, owner, { ...replace, replace:true }));
  const moved = await readSeasonalSelection(sql, owner);
  assert.equal(moved.event.id, other.id);
  await sql.begin(tx => applySeasonalSelection(tx, other.id, owner, { enabled:false, expectedEventId:other.id, expectedVersion:moved.version, replace:false }));
  assert.deepEqual(await readSeasonalSelection(sql, owner), { version:4, event:null });
  const log = await sql`SELECT details FROM admin_audit_log WHERE action='event.seasonal_selection'`;
  assert.equal(log.length, 3);
  assert.equal(log[2].details.eventId, null);
});
