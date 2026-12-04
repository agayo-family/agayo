import type { Sql, TransactionSql } from 'postgres';
import { AdminAccessError, hasPermission, type AdminAccess } from './admin';
import { db } from './db';
import { isHalloweenEvent } from '../event-presentation';
import type { AgayoEvent } from '../events';
import { seasonEnabled } from '../seasonal/config';
import type { SeasonalSelection, SeasonalSelectionChange } from '../seasonal/selection';

type SelectionDb = Sql | TransactionSql;

function hasSeasonalAccess(access: AdminAccess) {
  return (access.role === 'owner' || access.allEvents) && hasPermission(access, 'manage_events');
}

export function seasonalEventEditorEnabled() {
  return process.env.VERCEL_ENV !== 'production' && process.env.AGAYO_SEASON_EVENT_EDITOR === '1';
}

export async function readSeasonalSelection(sql: SelectionDb, access: AdminAccess): Promise<SeasonalSelection | null> {
  if (!seasonalEventEditorEnabled() || !hasSeasonalAccess(access)) return null;
  try {
    const [row] = await sql`SELECT s.version, s.event_id, e.title FROM public.seasonal_event_selection s
      LEFT JOIN public.events e ON e.id=s.event_id WHERE s.singleton=true`;
    if (!row) return null;
    return { version: Number(row.version), event: row.event_id ? { id: String(row.event_id), title: String(row.title) } : null };
  } catch {
    // Older databases and unavailable settings leave ordinary event editing usable.
    return null;
  }
}

export function parseSeasonalChange(request: Request, input: unknown, actor: AdminAccess): SeasonalSelectionChange {
  if (!hasSeasonalAccess(actor)) throw new AdminAccessError('Для сезонного выбора нужен доступ к управлению всеми событиями.', 403);
  const expected = new URL(request.url);
  const host = request.headers.get('host');
  // Next may normalize the internal hostname to localhost. The browser's
  // origin uses the Host of the actual request, including its port.
  if (host) expected.host = host;
  if (request.headers.get('origin') !== expected.origin || request.headers.get('sec-fetch-site') === 'cross-site') {
    throw new AdminAccessError('Недопустимый источник запроса', 403);
  }
  if (!seasonalEventEditorEnabled()) throw new AdminAccessError('Сезонный выбор пока недоступен.', 409);
  const change = input as Partial<SeasonalSelectionChange> | null;
  if (!change || typeof change.enabled !== 'boolean' || typeof change.replace !== 'boolean'
    || typeof change.expectedVersion !== 'number' || !Number.isSafeInteger(change.expectedVersion) || change.expectedVersion < 1
    || !(change.expectedEventId === null || typeof change.expectedEventId === 'string'
      && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(change.expectedEventId))) {
    throw new AdminAccessError('Некорректные данные сезонного оформления.', 400);
  }
  return change as SeasonalSelectionChange;
}

export async function applySeasonalSelection(tx: TransactionSql, eventId: string, actor: AdminAccess, change: SeasonalSelectionChange) {
  if (change.enabled) {
    const [event] = await tx`SELECT slug,title FROM public.events WHERE id=${eventId}`;
    if (!event || isHalloweenEvent({ slug: String(event.slug), title: String(event.title) })) {
      throw new AdminAccessError('Для этого мероприятия сохраняется его собственное оформление.', 409);
    }
  }
  const [schema] = await tx`SELECT to_regclass('public.seasonal_event_selection') IS NOT NULL AS ready`;
  if (!schema?.ready) throw new AdminAccessError('Сезонный выбор пока недоступен.', 409);
  const [row] = await tx`SELECT event_id, version FROM public.seasonal_event_selection WHERE singleton=true FOR UPDATE`;
  if (!row) throw new AdminAccessError('Сезонный выбор пока недоступен.', 409);
  const previous = row.event_id ? String(row.event_id) : null;
  const version = Number(row.version);
  if (previous !== change.expectedEventId || version !== change.expectedVersion) {
    throw new AdminAccessError('Сезонный выбор уже изменился. Проверь текущее событие и подтверди выбор ещё раз.', 409);
  }
  if (!change.enabled && previous !== eventId) return;
  if (change.enabled && previous && previous !== eventId && !change.replace) {
    throw new AdminAccessError('Подтверди замену выбранного сезонного мероприятия.', 409);
  }
  const next = change.enabled ? eventId : null;
  if (next === previous) return;
  await tx`UPDATE public.seasonal_event_selection SET event_id=${next}, version=version+1 WHERE singleton=true`;
  await tx`INSERT INTO public.admin_audit_log(actor_user_id,action,target_type,target_id,details)
    VALUES(${actor.userId},'event.seasonal_selection','event',${eventId},
    ${JSON.stringify({ previousEventId: previous, eventId: next })}::text::jsonb)`;
}

export async function isSelectedSeasonalEvent(event: Pick<AgayoEvent, 'id' | 'slug' | 'status'>) {
  if (!seasonEnabled() || event.status !== 'published') return false;
  // The live campaign targets the existing event; only the isolated Preview uses the editor.
  if (process.env.VERCEL_ENV === 'production') return event.slug === 'loading-2027';
  if (!event.id || !process.env.DATABASE_URL) return false;
  try {
    const [row] = await db()`SELECT 1 FROM public.seasonal_event_selection s
      JOIN public.events e ON e.id=s.event_id
      WHERE s.singleton=true AND s.event_id=${event.id} AND e.status='published'
        AND (to_jsonb(e)->>'deleted_at') IS NULL`;
    return Boolean(row);
  } catch {
    return false;
  }
}
