// Local preview database adapter. The normal pages and APIs handle all requests.
const { createHash } = require('node:crypto');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { pathToFileURL } = require('node:url');

const sentinel = 'postgres://synthetic:synthetic@fixture.invalid/synthetic';
if (process.env.DATABASE_URL !== sentinel) throw new Error('Use the isolated seasonal preview launcher.');

const root = join(__dirname, '..');
const { resolve } = require('node:path');
const { createRequire } = require('node:module');
const projectRequire = createRequire(join(root, 'package.json'));
const driverTypes = pathToFileURL(resolve(projectRequire.resolve('postgres'), '../../src/types.js'));
let connection;

async function createFixture() {
  const pg = new PGlite();
  const { serializers } = await import(driverTypes.href);
  for (const name of readdirSync(join(root, 'db')).filter(name => /^\d+_.*\.sql$/.test(name)).sort()) {
    const migration = readFileSync(join(root, 'db', name), 'utf8');
    // PGlite provides gen_random_uuid() in core. No external extension is installed.
    await pg.exec(migration.replace(/^CREATE EXTENSION IF NOT EXISTS pgcrypto;\s*$/m, ''));
  }
  if (process.env.AGAYO_SEASON_EVENT_EDITOR === '1') {
    await pg.exec(readFileSync(join(root, 'planning/020_seasonal_event_selection.sql'), 'utf8'));
  }

  await pg.exec(`
    INSERT INTO users(id, email, first_name, last_name, display_name) VALUES
      ('00000000-0000-4000-8000-000000000001', 'owner@example.test', 'Тест', 'Владелец', 'Тестовый владелец'),
      ('00000000-0000-4000-8000-000000000002', 'guest@example.test', 'Тест', 'Гость', 'Тестовый гость'),
      ('00000000-0000-4000-8000-000000000003', 'editor@example.test', 'Тест', 'Редактор', 'Тестовый редактор');
    INSERT INTO admin_memberships(user_id, role, all_events, permissions)
      VALUES('00000000-0000-4000-8000-000000000003', 'organizer', false, '["manage_events"]');
    INSERT INTO admin_event_access(membership_id, event_slug)
      SELECT id,'loading-2027-fixture' FROM admin_memberships;
    INSERT INTO events(id,slug,title,starts_at,ends_at,age_label,city,venue,status,sales_state,ticket_mode,hero_image,poster_image,description)
      VALUES
      ('00000000-0000-4000-8000-000000000011','loading-2027-fixture','Loading... 2027','2026-12-28T18:00:00+03:00','2026-12-28T21:00:00+03:00','14+','Йошкар-Ола','Secret Place','published','open','general-admission','/events/vernite-lampovost-poster.jpg','/events/vernite-lampovost-poster.jpg','Демонстрационное событие для проверки оформления.'),
      ('00000000-0000-4000-8000-000000000012','winter-meeting-fixture','Другая встреча','2026-12-29T18:00:00+03:00','2026-12-29T21:00:00+03:00','14+','Йошкар-Ола','Secret Place','published','open','general-admission','/events/vernite-lampovost-poster.jpg','/events/vernite-lampovost-poster.jpg','Событие для сравнения исходной палитры.'),
      ('00000000-0000-4000-8000-000000000013','agayo-halloween-история-одного-клоуна','AGAYO HALLOWEEN: ПОСЛЕДНЯЯ УЛЫБКА','2026-10-31T18:00:00+03:00',null,'14+','Йошкар-Ола','Secret Place','published','closed','general-admission','/events/vernite-lampovost-poster.jpg','/events/vernite-lampovost-poster.jpg','Тестовый архив.');
    INSERT INTO event_ticket_categories(event_id,category_key,name,price,note,inventory,sort_order)
      SELECT id,'standard','STANDARD',700,'Вход на мероприятие',40,0 FROM events WHERE sales_state='open';
    INSERT INTO event_ticket_categories(event_id,category_key,name,price,note,inventory,sort_order)
      SELECT id,'premium','PREMIUM',1200,'Расширенный формат',15,1 FROM events WHERE sales_state='open';
    INSERT INTO event_ticket_categories(event_id,category_key,name,price,note,inventory,sort_order)
      SELECT id,'sold-out','АРХИВНАЯ КАТЕГОРИЯ',500,'Тест недоступного варианта',0,2 FROM events WHERE sales_state='open';
    INSERT INTO event_program_items(event_id,time_label,title)
      SELECT id,'18:00','Открытие' FROM events WHERE sales_state='open';
    UPDATE media_photos SET is_published=false;
    INSERT INTO media_photos(id,event_slug,url,caption,is_featured)
      VALUES ('00000000-0000-4000-8000-000000000021','loading-2027-fixture','/events/vernite-lampovost-poster.jpg','Демонстрационный кадр',true);
    INSERT INTO orders(id,public_id,user_id,event_slug,email,owner_name,status,subtotal,total,paid_at)
      VALUES ('00000000-0000-4000-8000-000000000031','ORDER-SEASON-027','00000000-0000-4000-8000-000000000002','loading-2027-fixture','guest@example.test','Тестовый гость','paid',700,700,now());
    INSERT INTO tickets(public_id,qr_token,order_id,user_id,event_slug,owner_name,category_id,category_name,status)
      SELECT 'AGY-FIXTURE-' || upper(ticket_status), 'season-fixture-' || ticket_status, id, user_id, event_slug, owner_name, 'standard', 'STANDARD', ticket_status
      FROM orders CROSS JOIN unnest(ARRAY['valid','used','refunded','cancelled']) AS states(ticket_status) WHERE public_id='ORDER-SEASON-027';
  `);
  for (const [role, id] of [['owner','1'], ['guest','2'], ['editor','3']]) {
    const digest = createHash('sha256').update('season-fixture-' + role).digest('hex');
    await pg.query('INSERT INTO sessions(user_id,token_hash,expires_at) VALUES ($1,$2,now()+interval \'1 day\')', [
      '00000000-0000-4000-8000-00000000000' + id, digest,
    ]);
  }
  return { pg, serializers };
}

function driver(executor, serializers) {
  const tagged = async (strings, ...values) => {
    const query = strings.reduce((text, part, index) => text + (index ? '$' + index : '') + part, '');
    return (await executor.query(query, values, { serializers })).rows;
  };
  tagged.begin = callback => executor.transaction(tx => callback(driver(tx, serializers)));
  tagged.unsafe = async statement => (await executor.query(statement)).rows;
  return tagged;
}

function localPostgres(url) {
  if (url !== sentinel) throw new Error('The preview only accepts its synthetic database.');
  const getDriver = () => {
    connection ??= createFixture();
    return connection.then(({ pg, serializers }) => driver(pg, serializers));
  };
  const sql = async (...args) => (await getDriver())(...args);
  sql.begin = async callback => (await getDriver()).begin(callback);
  sql.unsafe = async value => (await getDriver()).unsafe(value);
  return sql;
}

module.exports = localPostgres;
