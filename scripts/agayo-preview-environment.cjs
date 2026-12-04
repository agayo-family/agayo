const branch = 'staging-agayo-loading-2027';
const disposableOwner = 'owner@agayo-preview.example.test';
const providerKeys = [
  'EMAIL_PROVIDER_API_KEY', 'EMAIL_FROM', 'SMS_RU_API_ID', 'SMS_RU_FROM',
  'TELEGRAM_BOT_TOKEN', 'TELEGRAM_BOT_USERNAME', 'TELEGRAM_WEBHOOK_SECRET',
  'YOOKASSA_SHOP_ID', 'YOOKASSA_SECRET_KEY', 'CRON_SECRET',
  'BLOB_READ_WRITE_TOKEN', 'VK_ACCESS_TOKEN', 'FISCALIZATION_CONFIRMED',
];

function configurePreview(env = process.env) {
  if (env.VERCEL !== '1' || env.VERCEL_ENV !== 'preview'
    || env.VERCEL_GIT_COMMIT_REF !== branch || env.AGAYO_PREVIEW_TARGET !== 'agayo-8n2v') {
    throw new Error('This build is restricted to the AGAYO release preview.');
  }
  let database;
  try { database = new URL(env.AGAYO_PREVIEW_DATABASE_URL); } catch { /* Discard sensitive invalid input. */ }
  const endpoint = env.AGAYO_PREVIEW_DB_HOST;
  if (!database || !['postgres:', 'postgresql:'].includes(database.protocol)
    || !endpoint || database.hostname !== endpoint || !endpoint.endsWith('.neon.tech')) {
    throw new Error('An isolated AGAYO Preview database is required.');
  }
  let inheritedHost;
  try { inheritedHost = new URL(env.DATABASE_URL).hostname; } catch { /* No inherited connection. */ }
  if (inheritedHost && inheritedHost.replace('-pooler.', '.') === endpoint.replace('-pooler.', '.')
      && env.AGAYO_PREVIEW_INITIALIZED !== '1') {
    throw new Error('Preview database endpoint matches the inherited default database.');
  }
  if ((env.AGAYO_PREVIEW_LOGIN || '').length < 32 || (env.AGAYO_PREVIEW_AUTH_SECRET || '').length < 32) {
    throw new Error('Dedicated Preview authentication settings are required.');
  }
  if (!env.VERCEL_URL?.endsWith('.vercel.app')) throw new Error('A dedicated Preview deployment URL is required.');
  for (const key of providerKeys) delete env[key];
  // Marketplace integrations can expose prefixed Blob credentials as well.
  for (const key of Object.keys(env)) {
    if (key.endsWith('_BLOB_READ_WRITE_TOKEN')) delete env[key];
  }
  env.DATABASE_URL = env.AGAYO_PREVIEW_DATABASE_URL;
  env.AUTH_SECRET = env.AGAYO_PREVIEW_AUTH_SECRET;
  env.AGAYO_OWNER_EMAIL = disposableOwner;
  env.PAYMENTS_ENABLED = '0';
  env.YOOKASSA_RECEIPT_REQUIRED = '0';
  env.NEXT_PUBLIC_SITE_URL = 'https://' + env.VERCEL_URL;
  env.AGAYO_PREVIEW_INITIALIZED = '1';
}

function configureBuild(env = process.env) {
  if (env.VERCEL_ENV === 'preview') return configurePreview(env);

  if (env.VERCEL !== '1' || env.VERCEL_ENV !== 'production'
    || !['agayo.ru', 'www.agayo.ru'].includes(env.VERCEL_PROJECT_PRODUCTION_URL)
    || env.AGAYO_PREVIEW_INITIALIZED === '1') {
    throw new Error('Production builds are restricted to the existing AGAYO project.');
  }
  let database;
  try { database = new URL(env.DATABASE_URL); } catch { /* Do not disclose connection details. */ }
  if (!database?.hostname || !['postgres:', 'postgresql:'].includes(database.protocol)
    || database.hostname.replace('-pooler.', '.') === env.AGAYO_PREVIEW_DB_HOST?.replace('-pooler.', '.')) {
    throw new Error('Production must keep its own AGAYO database.');
  }

  env.NEXT_PUBLIC_AGAYO_SEASON ??= '1';
  env.NEXT_PUBLIC_AGAYO_SEASON_TEST_CONTROLS = '0';
}

module.exports = { configureBuild, configurePreview, disposableOwner };
