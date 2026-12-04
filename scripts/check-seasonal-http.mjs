// The isolated previews must be running in the same network namespace as this check.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';

const out = path.resolve(process.argv[2] || 'seasonal-evidence');
const candidate = process.argv[3] || 'http://127.0.0.1:3037';
const baseline = process.argv[4] || 'http://127.0.0.1:3038';
for (const origin of [candidate, baseline]) assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
await mkdir(path.join(out, 'ssr'), { recursive: true });

const event = '/events/loading-2027-fixture';
const other = '/events/winter-meeting-fixture';
const checkout = event + '/checkout?category=standard';
const ticket = '/tickets/season-fixture-';
const routes = {
  home:'/', gallery:'/gallery', catalog:'/events', about:'/about', event, other, checkout, profile:'/profile',
  favorites:'/profile/favorites', success:'/checkout/success', ticket:ticket+'valid', rules:event+'/rules',
};
const results = {};
const samples = [];
const responses = {};
const owner = 'owner';

async function request(origin, pathname, user, init = {}) {
  const headers = { ...init.headers, ...(user && { cookie:'agayo_session=season-fixture-' + user }) };
  const started = performance.now();
  const response = await fetch(origin + pathname, { redirect:'manual', ...init, headers, signal:AbortSignal.timeout(20000) });
  return { response, ttfb:performance.now() - started };
}

function markup(html) {
  const main = /<main\b[^>]*\bid="main-content"[^>]*>/.exec(html)?.[0];
  assert.ok(main, 'No main-content in SSR HTML');
  return { themed:main.includes('data-season="frozen"'), main };
}

function eventBody(detail, change) {
  const row = detail.event;
  return {
    title:row.title, startsAt:row.starts_at, endsAt:row.ends_at, ageLabel:row.age_label, city:row.city, venue:row.venue, address:row.address,
    description:row.description, secondaryDescription:row.secondary_description, eventRules:row.event_rules, posterImage:row.poster_image,
    status:row.status, salesState:row.sales_state, ticketMode:row.ticket_mode, themePrimary:row.theme_primary, themeSecondary:row.theme_secondary, themeAccent:row.theme_accent,
    tickets:detail.categories.map(item => ({
      id:item.category_key, name:item.name, price:item.price, inventory:item.inventory, note:item.note, hotEnabled:item.hot_enabled,
      themePrimary:item.theme_primary, themeSecondary:item.theme_secondary, themeAccent:item.theme_accent,
    })),
    program:detail.program.map(item => ({ timeLabel:item.time_label, title:item.title })),
    ...(change && { seasonalSelection:change }),
  };
}

async function adminRequest(url, data, user = owner, origin = candidate, method = 'PATCH') {
  return (await request(candidate, url, user, {
    method, body:JSON.stringify(data), headers:{ origin,'content-type':'application/json' },
  })).response;
}

async function json(url, user = owner) {
  const { response } = await request(candidate, url, user);
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

const api = '/api/admin/events';
const start = await json(api);
assert.deepEqual(start.seasonalSelection, { version:1, event:null });
const createBefore = await request(candidate, api);
assert.ok([401,403].includes(createBefore.response.status));
const scopedView = await json(api, 'editor');
assert.equal(scopedView.seasonalSelection, undefined);
const [first, second] = [event,other].map(item => start.events.find(e => '/events/' + e.slug === item));
const firstUrl = api + '/' + first.id;
const secondUrl = api + '/' + second.id;
const firstData = await json(firstUrl);
const secondData = await json(secondUrl);
const pick = { enabled:true, expectedVersion:1, expectedEventId:null, replace:false };

assert.equal((await adminRequest(firstUrl, { ...eventBody(firstData,pick), status:'draft' }, 'editor')).status, 403);
assert.equal((await adminRequest(firstUrl, eventBody(firstData,pick), owner, 'http://foreign.test')).status, 403);
const before = await request(candidate, event);
assert.equal(markup(await before.response.text()).themed, false);
const firstSave = await adminRequest(firstUrl, eventBody(firstData,pick));
assert.equal(firstSave.status, 200, await firstSave.text());
const snapshot = (await json(api)).seasonalSelection;
assert.equal(snapshot.event.id, first.id);

const stale = await adminRequest(secondUrl, { ...eventBody(secondData,pick), title:'Черновой заголовок' });
assert.equal(stale.status, 409, await stale.text());
assert.equal((await json(secondUrl)).event.title, second.title);
const move = { ...pick, expectedVersion:snapshot.version, expectedEventId:first.id };
assert.equal((await adminRequest(secondUrl, eventBody(secondData,move))).status, 409);

const add = await adminRequest(api, { ...eventBody(secondData, { ...move, replace:true }), title:'Третья тестовая встреча', status:'draft' }, owner, candidate, 'POST');
assert.equal(add.status, 200, await add.clone().text());
const created = await add.json();
const moved = (await json(api)).seasonalSelection;
assert.equal(moved.event.id, created.id);
assert.equal((await request(candidate, '/events/' + created.slug)).response.status, 404);
const createdPreview = await request(candidate, '/events/' + created.slug + '?preview=admin&season=2027', 'owner');
assert.equal(createdPreview.response.status, 200);
assert.equal(markup(await createdPreview.response.text()).themed, true);
const restore = await adminRequest(firstUrl, eventBody(firstData, {
  ...pick, expectedVersion:moved.version, expectedEventId:created.id, replace:true,
}));
assert.equal(restore.status, 200, await restore.clone().text());
assert.equal((await json(api)).seasonalSelection.event.id, first.id);
results.admin = { initial:null, unauthorized:createBefore.response.status, scoped:403, foreignOrigin:403, stale:409, unconfirmed:409, atomicRollback:true, createAndEdit:true };

for (const [label, origin] of [['baseline',baseline], ['candidate',candidate]]) {
  for (const [name, route] of Object.entries(routes)) {
    const user = ['profile','favorites'].includes(name) ? 'guest' : null;
    const { response } = await request(origin, route, user);
    assert.equal(response.status,200, label + ' ' + name);
    const html = await response.text();
    const expectedTheme = label === 'candidate' && ['event','checkout','profile','favorites','success','ticket'].includes(name);
    assert.equal(markup(html).themed, expectedTheme, name);
    const main = markup(html).main;
    assert.doesNotMatch(html, /<[^>]+class="s27-(?:intro|scene|snow)[\s"]/);
    await writeFile(path.join(out,'ssr',label+'-'+name+'.html'),html);
    (responses[label] ??= {})[name] = { status:response.status, themed:expectedTheme, marker:main.match(/data-season-view="([^"]+)"/)?.[1] };
  }
}
for (const [route,status] of [[other+'?preview=admin&season=2027',404],[event+'/unknown',404],[ticket+'unknown',404],
                            ['/tickets/demo-agayo-night',307],['/events/agayo-night/tickets',307]]) {
  assert.equal((await request(candidate,route)).response.status,status,route);
}

const statuses = { used:'ИСПОЛЬЗОВАН', refunded:'ВОЗВРАЩЁН', cancelled:'ОТМЕНЁН' };
for (const [value,label] of Object.entries(statuses)) {
  const { response } = await request(candidate, ticket + value);
  const html = await response.text();
  assert.equal(response.status,200,value);
  assert.ok(html.includes(label),value);
  assert.equal(markup(html).themed,true,value);
  assert.equal(html.includes('class="live-ticket-qr"'),value !== 'used',value);
}

const payload = {};
for (const label of ['baseline','candidate']) {
  const origin = label === 'baseline' ? baseline : candidate;
  const html = await (await request(origin,ticket+'valid')).response.text();
  const png = html.match(/<img class="live-ticket-qr" src="data:image\/png;base64,([^"]+)"/)?.[1];
  assert.ok(png);
  const { data,info } = await sharp(Buffer.from(png,'base64')).flatten({background:'white'}).toColourspace('b-w').raw().toBuffer({ resolveWithObject:true });
  const source = new RGBLuminanceSource(new Uint8ClampedArray(data), info.width, info.height);
  const decoded = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
  assert.equal(decoded,'AGAYO-TICKET:season-fixture-valid');
  payload[label] = png;
  await writeFile(path.join(out,'ssr','qr-'+label+'.png'),Buffer.from(png,'base64'));
}
assert.equal(payload.baseline,payload.candidate);
results.routes = responses;
results.ticket = { originalPngUnchanged:true, decoded:'AGAYO-TICKET:season-fixture-valid', states:Object.keys(statuses) };

const routeSample = { home:'/',event,checkout,profile:'/profile',ticket:ticket+'valid' };
for (const [label,origin] of [['baseline',baseline],['candidate',candidate]]) {
  for (const [name,route] of Object.entries(routeSample)) {
    const opts = name === 'profile' ? 'guest' : null;
    assert.equal((await request(origin,route,opts)).response.status,200);
    for (let iteration=1; iteration<=5; iteration++) {
      const { response,ttfb } = await request(origin,route,opts);
      const html = await response.text();
      assert.equal(response.status,200);
      samples.push({ variant:label,route:name,iteration,ttfb_ms:Number(ttfb.toFixed(2)),html_gzip:gzipSync(html).length });
    }
  }
}
let csv = 'variant,route,iteration,ttfb_ms,html_gzip\n';
for (const sample of samples) csv += Object.values(sample).join(',') + '\n';
await writeFile(path.join(out,'http-samples.csv'),csv);
await writeFile(path.join(out,'http-results.json'),JSON.stringify(results,null,2));
console.log('PASS: isolated HTTP routes, seasonal selection permissions/transactions, QR equality and decoding.');
