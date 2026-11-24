import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/server/db';
import { SESSION_COOKIE } from '@/lib/server/auth';
import { hash, randomToken, safeEqual } from '@/lib/server/security';
import { disposableOwner } from '@/scripts/agayo-preview-environment.cjs';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AGAYO Preview', robots: { index: false, follow: false } };

function isAvailable() {
  return process.env.VERCEL_ENV === 'preview' && process.env.AGAYO_PREVIEW_INITIALIZED === '1';
}

async function signIn(form: FormData) {
  'use server';
  const expected = process.env.AGAYO_PREVIEW_LOGIN;
  if (!isAvailable() || !expected || !safeEqual(String(form.get('code') || ''), expected)) notFound();
  const sql = db();
  const [user] = await sql`SELECT id FROM users WHERE email=${disposableOwner} LIMIT 1`;
  if (!user) notFound();
  const session = randomToken();
  await sql`INSERT INTO sessions(user_id, token_hash, expires_at) VALUES(${user.id}, ${hash(session)}, now() + interval '1 hour')`;
  (await cookies()).set(SESSION_COOKIE, session, { httpOnly: true, sameSite: 'lax', secure: true, maxAge: 3600, path: '/' });
  redirect('/admin');
}

export default function PreviewSignIn() {
  if (!isAvailable()) notFound();
  return <main className="inner-page"><div className="inner-wrap">
    <h1>Вход для проверки Preview</h1>
    <form action={signIn}><label>Код тестового доступа <input name="code" type="password" required /></label>
      <button type="submit">Открыть тестовую админку</button>
    </form>
  </div></main>;
}
