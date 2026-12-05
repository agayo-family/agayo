"""Chromium acceptance on the isolated AGAYO preview. All requests stay local."""
import argparse
import base64
import json
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('output', type=Path)
parser.add_argument('--candidate', default='http://127.0.0.1:3037')
parser.add_argument('--baseline', default='http://127.0.0.1:3038')
parser.add_argument('--chromium', default='/usr/bin/chromium')
args = parser.parse_args()
out = args.output.resolve()
(out / 'screens').mkdir(parents=True, exist_ok=True)
candidate, baseline = args.candidate, args.baseline
for origin in (candidate, baseline):
    assert urlsplit(origin).hostname in ('127.0.0.1', 'localhost'), 'Expected a loopback preview'
event = '/events/loading-2027-fixture'
other = '/events/winter-meeting-fixture'
checkout = event + '/checkout?category=standard'
ticket = '/tickets/season-fixture-'
phrase = '2026 ещё не закончился.'
columns = (1920, 1440, 1024, 768, 390, 375, 320)
results = {}
errors = []


def check(name, callback):
    try:
        results[name] = {'status': 'PASS', 'details': callback()}
        print('PASS', name, flush=True)
    except Exception as exc:
        results[name] = {'status': 'FAIL', 'error': str(exc)}
        print('FAIL', name, str(exc), flush=True)
    (out / 'browser-results.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))


def context(browser, width=1440, reduced='no-preference', user=None, **options):
    ctx = browser.new_context(viewport={'width': width, 'height': 900 if width > 700 else 780},
                              reduced_motion=reduced, **options)
    def local_only(route):
        host = urlsplit(route.request.url).hostname
        if host in ('127.0.0.1', 'localhost'):
            route.continue_()
        else:
            route.abort()
    ctx.route('**/*', local_only)
    if user:
        ctx.add_cookies([{'name': 'agayo_session', 'value': 'season-fixture-' + user, 'url': url}
                         for url in (candidate, baseline)])
    return ctx


def open_page(page, origin, path):
    response = page.goto(origin + path, wait_until='load')
    assert response.status == 200, (path, response.status)
    page.locator('main').first.wait_for(state='attached')


def screenshot(page, name):
    page.screenshot(path=out / 'screens' / (name + '.png'), timeout=7000)


def controls(page, **values):
    page.evaluate('values => dispatchEvent(new CustomEvent("agayo:season-config", { detail: values }))', values)


def theme(page, expected=True):
    if expected:
        expect(page.locator('#main-content')).to_have_attribute('data-season', 'frozen', timeout=5500)
    else:
        expect(page.locator('#main-content[data-season="frozen"]')).to_have_count(0)


def no_effects(page, include_snow=True):
    selector = '.s27-intro,.s27-scene'
    if include_snow:
        selector += ',.s27-snow,.s27-discovery'
    assert page.locator(selector).count() == 0, selector


def recorder(ctx, page):
    client = ctx.new_cdp_session(page)
    frames = []
    def frame(event):
        frames.append((event['metadata'].get('timestamp'), event['data']))
        client.send('Page.screencastFrameAck', {'sessionId': event['sessionId']})
    client.on('Page.screencastFrame', frame)
    client.send('Page.startScreencast', {'format': 'jpeg', 'quality': 82, 'maxWidth': 1280, 'maxHeight': 800, 'everyNthFrame': 1})
    def save():
        client.send('Page.stopScreencast')
        assert len(frames) > 30, len(frames)
        with tempfile.TemporaryDirectory(prefix='agayo-frames-') as directory:
            folder = Path(directory)
            lines = []
            for i, (stamp, data) in enumerate(frames):
                path = folder / f'{i:04}.jpg'
                path.write_bytes(base64.b64decode(data))
                duration = .04 if i == len(frames)-1 else max(.015, (frames[i+1][0] or 0) - (stamp or 0))
                lines += [f"file '{path}'", f'duration {duration:.4f}']
            lines += [lines[-2]]
            (folder / 'frames.txt').write_text('\n'.join(lines) + '\n')
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0',
                            '-i', folder / 'frames.txt', '-vf', 'scale=1280:800:force_original_aspect_ratio=decrease,pad=1280:800:(ow-iw)/2:(oh-ih)/2',
                            '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', 'faststart',
                            out / 'Loading_2027.mp4'], check=True)
        return len(frames)
    return save


def scene(browser):
    ctx = context(browser)
    page = ctx.new_page()
    page.on('pageerror', lambda error: errors.append('home: ' + str(error)))
    page.add_init_script("""window.shiftRecords = [];
      new PerformanceObserver(list => shiftRecords.push(...list.getEntries().map(e => ({
        t:e.startTime, score:e.value, recent:e.hadRecentInput,
        sources:e.sources.map(source => source.node?.className?.toString().slice(0,70))
      })))).observe({type:'layout-shift', buffered:true});""")
    save_video = recorder(ctx, page)
    try:
        open_page(page, candidate, '/')
        intro = page.locator('.s27-intro')
        expect(intro).to_be_visible()
        expect(intro.locator('.s27-intro-title')).not_to_have_class(re.compile('is-year'))
        expect(intro.get_by_role('button')).to_have_count(0)
        expect(intro.locator('.s27-intro-percent')).to_have_text('100%')
        expect(intro.locator('.s27-intro-year')).to_have_text('2027')
        screenshot(page, '02_introduction_100')
        expect(intro).to_have_count(0)
        theme(page, False)
        assert page.locator('#main-content').evaluate("(element) => !element.inert && document.body.style.overflow === ''")
        assert 'ВОСПОМИНАНИЯ' in page.locator('#landing-title').inner_text()
        poster = page.locator('.landing-hero-backdrop img')
        poster.wait_for()
        before = (poster.bounding_box(), poster.get_attribute('src'), page.locator('#landing-title').bounding_box())
        assert poster.evaluate("image => getComputedStyle(image).objectFit") == 'cover'
        assert page.locator('.landing-hero-backdrop').bounding_box() == page.locator('.landing-hero').bounding_box()
        telegram = page.get_by_role('link', name='AGAYO в Telegram')
        expect(telegram).to_be_visible()
        expect(telegram).to_have_attribute('href', 'https://t.me/aga_yo')
        assert not page.locator('.landing-actions').is_visible()
        screenshot(page, '01_home_before')
        canvas = page.locator('.s27-scene')
        canvas.wait_for(timeout=7500)
        page.wait_for_function("""() => {
          const canvas = document.querySelector('.s27-scene');
          const data = canvas.getContext('2d').getImageData(canvas.width / 2 - 145, canvas.height * .19, 290, 90).data;
          return data.some((value, i) => i % 4 === 3 && value >= 150);
        }""")
        theme(page, False)
        screenshot(page, '03_globe_fall')
        theme(page)
        screenshot(page, '05_wave')
        assert canvas.evaluate("element => getComputedStyle(element).pointerEvents === 'none'")
        expect(page.locator('.s27-snow')).to_be_attached()
        canvas.wait_for(state='detached')
        expect(page.get_by_text(phrase, exact=False)).to_be_visible()
        assert before == (poster.bounding_box(), poster.get_attribute('src'), page.locator('#landing-title').bounding_box())
        expect(telegram).to_be_visible()
        assert not page.locator('.landing-actions').is_visible()
        screenshot(page, '06_home_after')
        frames = save_video()
        marks = page.evaluate("""performance.getEntriesByType('mark').filter(e => e.name.startsWith('s27-'))
          .map(({name,startTime}) => ({name,ms:Math.round(startTime)}))""")
        indexed = {entry['name']: entry['ms'] for entry in marks}
        delay = indexed['s27-globe-start'] - indexed['s27-main-interactive']
        assert 4950 <= delay <= 5600, delay
        assert 1000 <= indexed['s27-theme-commit'] - indexed['s27-globe-start'] <= 1350, marks
        shift = page.evaluate('window.shiftRecords')
        mascot = page.locator('.s27-discovery[data-ready]')
        expect(mascot).to_be_visible(timeout=7000)
        reply = mascot.locator('p')
        expect(reply).to_have_text(re.compile(r'\S+'))
        expect(reply).to_have_css('animation-name', 'none')
        expect(reply).to_have_css('-webkit-text-fill-color', 'rgb(23, 38, 53)')
        discoveries = [reply.inner_text()]
        screenshot(page, '07_character')
        controls(page, characters=False)
        expect(page.locator('.s27-discovery')).to_have_count(0)
        replay = page.get_by_role('button', name='Повторить трансформацию')
        replay.click()
        page.locator('.s27-scene').wait_for()
        theme(page, False)
        page.locator('.s27-scene').wait_for(state='detached')
        theme(page)
        no_effects(page, include_snow=False)
        page.reload(wait_until='load')
        theme(page)
        expect(page.locator('.s27-intro,.s27-scene')).to_have_count(0)
        return {'marks': marks, 'delay_ms': delay, 'video_frames': frames, 'replies': discoveries, 'layout_shifts': shift}
    finally:
        ctx.close()


def cold_intro(browser):
    with context(browser, width=390, is_mobile=True, has_touch=True) as ctx:
        page = ctx.new_page()
        page.add_init_script("""(() => {
          const watch = new MutationObserver(() => {
            const intro = document.querySelector('dialog.s27-intro[open]');
            if (!intro) return;
            watch.disconnect();
            const ready = performance.now() + 1800;
            while (performance.now() < ready) {} // Simulate a long task before the first frame.
            requestAnimationFrame(() => { window.introFirstFrame = performance.now(); });
            setTimeout(() => {
              const main = document.querySelector('#main-content:not([data-season-loading])');
              const streamed = main.cloneNode(false);
              streamed.hidden = true;
              main.before(streamed);
            }, 120);
          });
          watch.observe(document, { subtree:true, childList:true, attributes:true, attributeFilter:['open'] });
        })();""")
        assert page.goto(candidate + '/', wait_until='commit').ok
        intro = page.locator('dialog.s27-intro[open]')
        expect(intro).to_be_visible(timeout=8000)
        expect(intro.locator('.s27-intro-percent')).to_have_text('100%', timeout=5500)
        expect(intro).to_have_count(0, timeout=3000)
        elapsed = page.evaluate('performance.now() - window.introFirstFrame')
        assert elapsed >= 2800, elapsed
        assert page.evaluate("sessionStorage.getItem('agayo:loading-2027-v1:intro')") == '1'
        assert page.evaluate("performance.getEntriesByName('s27-intro-start').length") == 1
        return {'visible_ms':round(elapsed), 'complete':True}


def payload(detail, decision=None, title=None):
    row = detail['event']
    result = {'title': title or row['title'], 'startsAt': row['starts_at'], 'endsAt': row['ends_at'],
              'ageLabel': row['age_label'], 'city': row['city'], 'venue': row['venue'], 'address': row['address'],
              'description': row['description'], 'secondaryDescription': row['secondary_description'],
              'posterImage': row['poster_image'], 'eventRules': row['event_rules'], 'status': row['status'],
              'salesState': row['sales_state'], 'ticketMode': row['ticket_mode'],
              'themePrimary': row['theme_primary'], 'themeSecondary': row['theme_secondary'], 'themeAccent': row['theme_accent'],
              'tickets': [{'id': item['category_key'], 'name': item['name'], 'price': item['price'], 'inventory': item['inventory'],
                           'note': item['note'], 'hotEnabled': item['hot_enabled']} for item in detail['categories']],
              'program': [{'timeLabel': item['time_label'], 'title': item['title']} for item in detail['program']]}
    if decision is not None:
        result['seasonalSelection'] = decision
    return result


def admin(browser):
    owner = context(browser, user='owner')
    scoped = context(browser, user='editor')
    guest = context(browser)
    try:
        url = candidate + '/api/admin/events'
        headers = {'Origin':candidate}
        assert guest.request.get(url).status in (401,403)
        listing = owner.request.get(url).json()
        initial = listing['seasonalSelection']
        assert initial == {'version':1,'event':None}
        first, second = [next(item for item in listing['events'] if item['slug'] == path.split('/')[-1]) for path in (event, other)]
        change = {'enabled':True,'expectedVersion':1,'expectedEventId':None,'replace':False}
        assert 'seasonalSelection' not in scoped.request.get(url).json()
        first_url = url + '/' + first['id']
        second_url = url + '/' + second['id']
        first_details = owner.request.get(first_url).json()
        second_details = owner.request.get(second_url).json()
        denied = scoped.request.patch(first_url, data={**payload(first_details, change), 'status':'draft'}, headers=headers)
        assert denied.status == 403, (denied.status, denied.text())
        foreign = owner.request.patch(first_url, data=payload(first_details, change), headers={'Origin':'http://invalid.test'})
        assert foreign.status == 403, (foreign.status, foreign.text())
        page = owner.new_page()
        open_page(page, candidate, '/admin')
        page.get_by_role('button', name='События', exact=True).click()
        page.get_by_role('button', name=re.compile('Создать событие')).click()
        checkbox = page.get_by_role('checkbox', name=re.compile('Новогоднее оформление'))
        expect(checkbox).not_to_be_checked()
        page.get_by_text('Предпросмотр оформления', exact=True).click()
        screenshot(page, '15_admin_new_event')
        page.get_by_role('button', name=re.compile('К событиям')).click()
        page.locator('.admin-event-list article').filter(has_text=first['title']).get_by_role('button',name='Редактировать').click()
        checkbox.check()
        page.get_by_role('button', name='Сохранить изменения', exact=True).click()
        expect(page.get_by_text('Изменения сохранены.', exact=True)).to_be_visible()
        current = owner.request.get(url).json()['seasonalSelection']
        assert current['event']['id'] == first['id']
        preview = owner.new_page()
        open_page(preview, candidate, event + '?preview=admin&season=2027')
        theme(preview)
        no_effects(preview)
        assert guest.request.get(candidate + event + '?preview=admin&season=2027').status == 404
        screenshot(preview, '14_selected_admin_preview')
        preview.close()
        stale = owner.request.patch(second_url, data=payload(second_details, change, 'Несохранённый заголовок'), headers=headers)
        assert stale.status == 409, (stale.status, stale.text())
        fresh = {**change, 'expectedVersion':current['version'],'expectedEventId':first['id']}
        unconfirmed = owner.request.patch(second_url, data=payload(second_details, fresh), headers=headers)
        assert unconfirmed.status == 409, (unconfirmed.status, unconfirmed.text())
        assert owner.request.get(second_url).json()['event']['title'] == second['title']
        page.get_by_role('button', name=re.compile('К событиям')).click()
        page.locator('.admin-event-list article').filter(has_text=second['title']).get_by_role('button',name='Редактировать').click()
        checkbox.check()
        page.once('dialog', lambda dialog: dialog.dismiss())
        page.get_by_role('button', name='Сохранить изменения', exact=True).click()
        assert owner.request.get(url).json()['seasonalSelection'] == current
        page.once('dialog', lambda dialog: dialog.accept())
        page.get_by_role('button', name='Сохранить изменения', exact=True).click()
        expect(page.get_by_text('Изменения сохранены.', exact=True)).to_be_visible()
        replaced = owner.request.get(url).json()['seasonalSelection']
        assert replaced['event']['id'] == second['id']
        revert = {**fresh, 'expectedVersion':replaced['version'],'expectedEventId':second['id'],'replace':True}
        restored = owner.request.patch(first_url, data=payload(first_details, revert), headers=headers)
        assert restored.ok, restored.text()
        assert owner.request.get(url).json()['seasonalSelection']['event']['id'] == first['id']
        screenshot(page, '16_admin_selection')
        return {'denied_status':denied.status, 'foreign_origin_status':foreign.status, 'stale_status':stale.status,
                'unconfirmed_status':unconfirmed.status,'versions':[1, current['version'],replaced['version'],replaced['version']+1]}
    finally:
        owner.close()
        scoped.close()
        guest.close()


def protected_routes(browser):
    with context(browser, reduced='reduce', user='guest') as ctx:
        page = ctx.new_page()
        for i, (path, name) in enumerate([(event,'selected_event'),('/profile','profile'),('/profile/favorites','favorites'),
                (checkout,'checkout'),('/checkout/success','checkout_result'),(ticket + 'valid','ticket')]):
            open_page(page, candidate, path)
            theme(page)
            no_effects(page, include_snow=path.startswith(checkout) or 'checkout' in path)
            screenshot(page, str(8+i).zfill(2) + '_' + name)
        for path in (other, '/events', '/about', '/legal', '/auth', '/admin-preview', '/gallery?preview=admin', event + '/rules'):
            open_page(page, candidate, path)
            theme(page, False)
            no_effects(page, include_snow=False)
        result = page.goto(candidate + '/events/this-fixture-does-not-exist', wait_until='load')
        assert result.status == 404
        no_effects(page)
        open_page(page, candidate, '/gallery')
        theme(page)
        no_effects(page, include_snow=False)
        screenshot(page, '17_gallery')
        for path in ('/', '/profile'):
            open_page(page, candidate, path)
            theme(page)
            no_effects(page, include_snow=False)
        assert page.evaluate("sessionStorage.getItem('agayo:loading-2027-v1:intro')") is None
        assert page.evaluate("sessionStorage.getItem('agayo:loading-2027-v1:active')") is None
    with context(browser, java_script_enabled=False) as ctx:
        page = ctx.new_page()
        for path in (event, checkout, '/profile', ticket + 'valid'):
            open_page(page, candidate, path)
            theme(page)
            no_effects(page)
        open_page(page, candidate, '/')
        theme(page, False)
        assert page.get_by_role('link',name='Перейти к афише').is_visible()
    return {'static_direct_ssr': True, 'protected': 9, 'legacy_ticket_redirects': True}


def interactions(browser):
    with context(browser, user='guest') as ctx:
        page = ctx.new_page()
        open_page(page, candidate, '/profile')
        theme(page)
        no_effects(page, include_snow=False)
        assert page.evaluate("sessionStorage.getItem('agayo:loading-2027-v1:intro')") is None
        first_name = page.locator('.profile-settings-section form input').first
        first_name.fill('Сохранить ввод')
        expect(page.locator('.s27-snow,.s27-discovery')).to_have_count(0)
        assert first_name.input_value() == 'Сохранить ввод'
        open_page(page, candidate, '/')
        intro = page.locator('dialog.s27-intro[open]')
        expect(intro).to_be_visible()
        page.keyboard.press('Escape')
        page.mouse.click(15, 15)
        expect(intro).to_be_visible()
        expect(intro.locator('.s27-intro-title')).to_have_class(re.compile('is-year'))
        expect(intro).to_have_count(0)
        assert page.locator('#main-content').evaluate('node => !node.inert && document.body.style.overflow === ""')
        page.evaluate("""Object.defineProperty(document, 'hidden', { configurable:true, value:true });
          Object.defineProperty(document, 'visibilityState', { configurable:true, value:'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));""")
        page.wait_for_timeout(5200)
        no_effects(page)
        page.evaluate("""delete document.hidden;delete document.visibilityState;
          document.dispatchEvent(new Event('visibilitychange'));""")
        page.locator('.s27-scene').wait_for(timeout=7200)
        controls(page, enabled=False)
        expect(page.locator('.s27-scene')).to_have_count(0)
        theme(page, False)
        no_effects(page)
        assert page.locator('#main-content').evaluate('node => !node.inert && document.body.style.overflow === ""')
        controls(page, enabled=True, globe=False)
        theme(page)
        expect(page.locator('.s27-replay')).to_have_count(0)
        open_page(page, candidate, '/about')
        theme(page, False)
        no_effects(page, include_snow=False)
        expect(page.locator('.s27-snow')).to_have_count(0)
        expect(page.locator('.s27-discovery')).to_have_count(0)
        open_page(page, candidate, '/events')
        expect(page.locator('.s27-snow')).to_be_attached()
        theme(page, False)
        expect(page.locator('.s27-discovery')).to_have_count(0)
        open_page(page, candidate, '/events/agayo-halloween-история-одного-клоуна')
        no_effects(page)
        expect(page.locator('.halloween-controls')).to_be_attached()
    with context(browser) as ctx:
        page = ctx.new_page()
        open_page(page, candidate, '/')
        expect(page.locator('.s27-intro')).to_be_visible()
        controls(page, enabled=False)
        expect(page.locator('.s27-intro')).to_have_count(0)
        assert page.locator('#main-content').evaluate('node => !node.inert && document.body.style.overflow === ""')
    return {'intro_ignored': ['Escape', 'click'], 'hidden_time_ms':5200, 'off_during':['intro','fall']}


def checkout_contract(browser):
    versions = []
    for origin, label in ((baseline,'baseline'),(candidate,'candidate')):
        with context(browser, width=390, reduced='reduce') as ctx:
            page = ctx.new_page()
            tracked = []
            def mock(route):
                req = route.request
                path = urlsplit(req.url).path
                if path == '/api/promos/validate':
                    tracked.append((path, req.post_data_json))
                    route.fulfill(json={'code':'FIXTURE','discount':100,'total':1300}, status=200)
                elif path == '/api/orders':
                    tracked.append((path, req.post_data_json))
                    if sum(x[0] == path for x in tracked) == 1:
                        route.fulfill(json={'error':'Тестовая ошибка заказа'}, status=409)
                    else:
                        route.fulfill(json={'pending':True, 'orderId':'ORDER-SEASON-027'}, status=200)
                elif path == '/api/orders/ORDER-SEASON-027/status':
                    route.fulfill(json={'orderId':'ORDER-SEASON-027','status':'paid',
                                        'eventSlug':'loading-2027-fixture','ticketCount':2,
                                        'delivery':{'total':2,'sent':2,'failed':0}}, status=200)
                else:
                    route.fallback()
            page.route(origin + '/api/**', mock)
            open_page(page, origin, checkout)
            if label == 'candidate':
                theme(page)
                no_effects(page)
            expect(page.get_by_role('button',name=re.compile('АРХИВНАЯ КАТЕГОРИЯ'))).to_be_disabled()
            pay = page.locator('.checkout-pay-button')
            expect(pay).to_be_disabled()
            page.get_by_role('button', name='+', exact=True).click()
            page.locator('input[type=email]').fill('guest@example.test')
            page.locator('.checkout-fields input').nth(1).fill('Тестовый гость')
            page.locator('.checkout-promo-input input').fill('fixture')
            page.get_by_role('button',name=re.compile('ПРИМЕНИТЬ')).click()
            expect(page.get_by_text('Промокод FIXTURE применён')).to_be_visible()
            for box in page.locator('.checkout-consent input').all():
                box.check()
            expect(pay).to_be_enabled()
            amount = page.locator('.checkout-summary-total strong').inner_text().replace('\xa0', ' ')
            pay.click()
            expect(page.locator('.checkout-shell').get_by_role('alert')).to_have_text('Тестовая ошибка заказа')
            if label == 'candidate':
                screenshot(page, '18_checkout_error_390')
            pay.click()
            page.wait_for_url('**/checkout/success?order=ORDER-SEASON-027')
            expect(page.locator('.checkout-success-order strong')).to_have_text('ORDER-SEASON-027')
            if label == 'candidate':
                theme(page)
                no_effects(page)
            versions.append({'amount':amount,'requests':tracked})
    assert versions[0] == versions[1], versions
    return versions[1]


def ticket_checks(browser):
    colors = {}
    for origin,label in ((baseline,'baseline'),(candidate,'candidate')):
        with context(browser, reduced='reduce') as ctx:
            page = ctx.new_page()
            open_page(page, origin, ticket+'valid')
            image = page.locator('.live-ticket-qr')
            expect(image).to_be_visible()
            name = 'qr_' + label
            image.screenshot(path=out / 'screens' / (name + '.png'))
            colors[label] = image.evaluate("""image => ({
              payload:image.getAttribute('src'), boundary:getComputedStyle(image).borderTopWidth
            })""")
            if label == 'candidate':
                theme(page)
                page.emulate_media(media='print')
                expect(page.locator('.live-ticket-qr')).to_be_visible()
                image.screenshot(path=out / 'screens' / 'qr_print.png')
                page.pdf(path=out / 'ticket_print_fixture.pdf', format='A4', print_background=True)
                page.emulate_media(media='screen')
                for state, text in [('used','ИСПОЛЬЗОВАН'),('refunded','ВОЗВРАЩЁН'),('cancelled','ОТМЕНЁН')]:
                    open_page(page, origin, ticket + state)
                    theme(page)
                    expect(page.locator('.digital-ticket-topline strong')).to_have_text(text)
                    if state == 'used':
                        expect(page.locator('.live-ticket-qr')).to_have_count(0)
                    else:
                        expect(page.locator('.ticket-qr-wrap')).to_have_class(re.compile('is-disabled'))
                assert page.goto(origin + ticket + 'bad').status == 404
    assert colors['baseline']['payload'] == colors['candidate']['payload']
    return {'same_original_png':True,'boundary':colors['candidate']['boundary'],'states':['valid','used','refunded','cancelled','unknown']}


def responsive(browser):
    measurements = []
    for width in columns:
        with context(browser, width, reduced='reduce', user='guest', is_mobile=width < 600, has_touch=width < 600) as ctx:
            page = ctx.new_page()
            for path, name in (('/', 'home'),('/gallery','gallery'),(event,'event'),('/profile','profile'),(checkout,'checkout'),(ticket+'valid','ticket')):
                open_page(page, candidate, path)
                theme(page)
                doc = page.evaluate("""() => ({root:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth,
                    viewport:innerWidth, visual:visualViewport.width,
                    buttons:[...document.querySelectorAll('.landing-action,.checkout-pay-button,.event-hero-actions a')]
                      .map(node => ({label:node.innerText, left:Math.round(node.getBoundingClientRect().left), right:Math.round(node.getBoundingClientRect().right)}))})""")
                measurements.append({'width':width,'page':name,**doc})
                if width in (390,320):
                    screenshot(page, f'{name}_{width}')
    (out / 'responsive.json').write_text(json.dumps(measurements, ensure_ascii=False, indent=2))
    overflow = [m for m in measurements if m['scroll'] > m['root']+1 or m['visual'] > m['width']+1 or
                any(button['left'] < 0 or button['right'] > m['width']+1 for button in m['buttons'])]
    assert not overflow, overflow
    return {'widths':columns,'pages':6,'measurements':len(measurements)}


with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=args.chromium, args=['--no-sandbox','--disable-background-networking'])
    browser_name = {'browser':'Chromium','version':browser.version}
    (out / 'browser-environment.json').write_text(json.dumps(browser_name))
    for name, callback in [('cold_intro',cold_intro),('A08_admin',admin),('A01_A03_A04_A05_A06_A15_scene',scene),
                           ('A07_A09_A10_A11_A18_A19_direct',protected_routes),('A02_A10_A12_A16_A22_controls',interactions),
                           ('A13_checkout',checkout_contract),('A14_ticket',ticket_checks),('A24_responsive',responsive)]:
        check(name, lambda callback=callback: callback(browser))
    browser.close()
(out / 'page-errors.json').write_text(json.dumps(errors, ensure_ascii=False, indent=2))
if errors or any(record['status'] == 'FAIL' for record in results.values()):
    raise SystemExit(1)
