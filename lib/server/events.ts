import { db } from "./db";
import { AgayoEvent, events as staticEvents, isEventOnOrAfterToday } from "../events";
import { resolveEventRules } from "../legal";
import { cache } from "react";
import { hotBatchRemaining } from "./hot-tickets";

function fmtDate(value: Date) {
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "Europe/Moscow" }).format(value);
}
function fmtTime(value: Date) {
  return new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Moscow" }).format(value);
}

function eventFromRow(row: any, tickets: any[], program: any[], reservedByCategory: Map<string, number>, unreservedPendingByCategory = new Map<string, number>()): AgayoEvent {
  const start = new Date(row.starts_at as string);
  const end = row.ends_at ? new Date(row.ends_at as string) : null;
  const eventSlug = String(row.slug);

  return {
    id: String(row.id),
    slug: eventSlug,
    title: String(row.title),
    dateLabel: fmtDate(start),
    startsAt: start.toISOString(),
    endsAt: end?.toISOString(),
    timeLabel: end ? `${fmtTime(start)}—${fmtTime(end)}` : fmtTime(start),
    ageLabel: String(row.age_label),
    city: String(row.city),
    venue: row.venue ? String(row.venue) : undefined,
    address: row.address ? String(row.address) : undefined,
    alcoholFree: Boolean(row.alcohol_free),
    status: String(row.status) as AgayoEvent["status"],
    salesState: row.deleted_at ? "closed" : String(row.sales_state) as AgayoEvent["salesState"],
    ticketMode: String(row.ticket_mode) as AgayoEvent["ticketMode"],
    heroImage: String(row.hero_image || row.poster_image || "/events/vernite-lampovost-poster.jpg"),
    posterImage: row.poster_image ? String(row.poster_image) : undefined,
    ticketTheme: {
      primary: String(row.theme_primary || "#220708"),
      secondary: String(row.theme_secondary || "#751013"),
      accent: String(row.theme_accent || "#e12622"),
    },
    description: String(row.description || ""),
    secondaryDescription: String(row.secondary_description || ""),
    eventRules: resolveEventRules(row.event_rules, start),
    tickets: tickets
      .filter((ticket) => String(ticket.event_id) === String(row.id))
      .map((ticket) => {
        const inventory = ticket.inventory == null ? null : Number(ticket.inventory);
        const sold = Number(ticket.sold_count) || 0;
        const reserved = reservedByCategory.get(`${eventSlug}:${String(ticket.category_key)}`) || 0;
        const unreservedPending = unreservedPendingByCategory.get(`${eventSlug}:${String(ticket.category_key)}`) || 0;
        const remaining = inventory == null ? null : Math.max(0, inventory - sold - reserved - unreservedPending);
        const batchRemaining = hotBatchRemaining(Boolean(ticket.hot_enabled), ticket.hot_paid_units, remaining);
        return {
          id: String(ticket.category_key),
          name: String(ticket.name),
          price: Number(ticket.price),
          note: String(ticket.note || ""),
          inventory,
          remaining,
          soldOut: remaining === 0,
          hotTickets: batchRemaining ? { enabled: true, batchRemaining } : undefined,
          theme: ticket.theme_primary
            ? {
                primary: String(ticket.theme_primary),
                secondary: String(ticket.theme_secondary || row.theme_secondary || "#751013"),
                accent: String(ticket.theme_accent || row.theme_accent || "#e12622"),
              }
            : undefined,
        };
      }),
    program: program
      .filter((item) => String(item.event_id) === String(row.id))
      .map((item) => [String(item.time_label), String(item.title)] as [string, string]),
  };
}

async function loadDbEvents(): Promise<AgayoEvent[]> {
  if (!process.env.DATABASE_URL) return [];
  const sql = db();

  let rows: any[] = [];
  try {
    rows = (await sql`SELECT * FROM events e WHERE (to_jsonb(e)->>'deleted_at') IS NULL ORDER BY starts_at DESC`) as any[];
  } catch (error) {
    console.warn("Events DB rows:", error instanceof Error ? error.message : error);
    return [];
  }
  if (!rows.length) return [];

  // Child tables are deliberately loaded independently. A missing/older optional
  // table must never make an existing event disappear and turn its public route into 404.
  let tickets: any[] = [];
  let program: any[] = [];
  const reservedByCategory = new Map<string, number>();
  const unreservedPendingByCategory = new Map<string, number>();

  try {
    tickets = (await sql`
      SELECT c.*,
        COALESCE((
          SELECT COUNT(*)::int
          FROM tickets t
          JOIN events event_for_ticket ON event_for_ticket.id=c.event_id
          WHERE t.event_slug=event_for_ticket.slug
            AND t.category_id=c.category_key
            AND t.status IN ('valid','used')
        ),0)::int AS sold_count,
        COALESCE((
          SELECT SUM(oi.quantity) FROM order_items oi JOIN orders o ON o.id=oi.order_id
          JOIN events event_for_paid ON event_for_paid.id=c.event_id
          WHERE o.event_slug=event_for_paid.slug AND oi.ticket_category_id=c.category_key
            AND o.total>0 AND o.paid_at IS NOT NULL
            AND o.paid_at >= NULLIF(to_jsonb(c)->>'hot_batch_started_at','')::timestamptz
        ),0)::bigint AS hot_paid_units
      FROM event_ticket_categories c
      ORDER BY c.event_id, c.sort_order, c.name
    `) as any[];
  } catch (error) {
    console.warn("Event categories unavailable:", error instanceof Error ? error.message : error);
  }

  try {
    const reservations = (await sql`
      SELECT event_slug, category_id, SUM(reserved_quantity)::int AS reserved_count,
        SUM(unreserved_quantity)::int AS unreserved_pending_count
      FROM (
        SELECT r.event_slug,r.category_id,r.quantity AS reserved_quantity,0 AS unreserved_quantity
        FROM ticket_inventory_reservations r WHERE r.consumed_at IS NULL AND r.released_at IS NULL
        UNION ALL
        SELECT o.event_slug,oi.ticket_category_id,0,oi.quantity
        FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.status='pending'
          AND NOT EXISTS (SELECT 1 FROM ticket_inventory_reservations r WHERE r.order_id=o.id AND r.event_slug=o.event_slug
            AND r.category_id=oi.ticket_category_id AND r.consumed_at IS NULL AND r.released_at IS NULL)
      ) AS holds GROUP BY event_slug, category_id
    `) as any[];
    for (const row of reservations) {
      reservedByCategory.set(`${String(row.event_slug)}:${String(row.category_id)}`, Number(row.reserved_count) || 0);
      unreservedPendingByCategory.set(`${String(row.event_slug)}:${String(row.category_id)}`, Number(row.unreserved_pending_count) || 0);
    }
  } catch (error) {
    // Inventory reservations were introduced after the first event schema. Public
    // event pages should still render if that migration has not been applied yet.
    console.warn("Event reservations unavailable:", error instanceof Error ? error.message : error);
  }

  try {
    program = (await sql`
      SELECT p.* FROM event_program_items p ORDER BY p.event_id, p.sort_order
    `) as any[];
  } catch (error) {
    console.warn("Event program unavailable:", error instanceof Error ? error.message : error);
  }

  return rows.map((row) => eventFromRow(row, tickets, program, reservedByCategory, unreservedPendingByCategory));
}

async function loadDbEventBySlug(slug: string): Promise<AgayoEvent | null> {
  if (!process.env.DATABASE_URL) return null;
  const sql = db();
  let row: any;
  try {
    const rows = await sql`SELECT * FROM events WHERE slug=${slug} LIMIT 1`;
    row = rows[0];
  } catch (error) {
    console.warn("Event DB lookup:", error instanceof Error ? error.message : error);
    return null;
  }
  if (!row) return null;

  let tickets: any[] = [];
  let program: any[] = [];
  const reservedByCategory = new Map<string, number>();
  const unreservedPendingByCategory = new Map<string, number>();

  try {
    tickets = (await sql`
      SELECT c.*,
        COALESCE((
          SELECT COUNT(*)::int FROM tickets t
          WHERE t.event_slug=${slug}
            AND t.category_id=c.category_key
            AND t.status IN ('valid','used')
        ),0)::int AS sold_count,
        COALESCE((
          SELECT SUM(oi.quantity) FROM order_items oi JOIN orders o ON o.id=oi.order_id
          WHERE o.event_slug=${slug} AND oi.ticket_category_id=c.category_key
            AND o.total>0 AND o.paid_at IS NOT NULL
            AND o.paid_at >= NULLIF(to_jsonb(c)->>'hot_batch_started_at','')::timestamptz
        ),0)::bigint AS hot_paid_units
      FROM event_ticket_categories c
      WHERE c.event_id=${String(row.id)}
      ORDER BY c.sort_order, c.name
    `) as any[];
  } catch (error) {
    console.warn(`Categories for ${slug}:`, error instanceof Error ? error.message : error);
  }

  try {
    const reservations = (await sql`
      SELECT category_id, SUM(reserved_quantity)::int AS reserved_count,
        SUM(unreserved_quantity)::int AS unreserved_pending_count
      FROM (
        SELECT r.category_id,r.quantity AS reserved_quantity,0 AS unreserved_quantity
        FROM ticket_inventory_reservations r WHERE r.event_slug=${slug} AND r.consumed_at IS NULL AND r.released_at IS NULL
        UNION ALL
        SELECT oi.ticket_category_id,0,oi.quantity
        FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.event_slug=${slug} AND o.status='pending'
          AND NOT EXISTS (SELECT 1 FROM ticket_inventory_reservations r WHERE r.order_id=o.id AND r.event_slug=o.event_slug
            AND r.category_id=oi.ticket_category_id AND r.consumed_at IS NULL AND r.released_at IS NULL)
      ) AS holds GROUP BY category_id
    `) as any[];
    for (const item of reservations) {
      reservedByCategory.set(`${slug}:${String(item.category_id)}`, Number(item.reserved_count) || 0);
      unreservedPendingByCategory.set(`${slug}:${String(item.category_id)}`, Number(item.unreserved_pending_count) || 0);
    }
  } catch (error) {
    console.warn(`Reservations for ${slug}:`, error instanceof Error ? error.message : error);
  }

  try {
    program = (await sql`
      SELECT p.* FROM event_program_items p
      WHERE p.event_id=${String(row.id)}
      ORDER BY p.sort_order
    `) as any[];
  } catch (error) {
    console.warn(`Program for ${slug}:`, error instanceof Error ? error.message : error);
  }

  return eventFromRow(row, tickets, program, reservedByCategory, unreservedPendingByCategory);
}

export async function getAllEventsServer() {
  // Built-in examples are for an unconfigured local project only. Production
  // must not resurrect a removed/draft event or invent inventory on a DB error.
  if (!process.env.DATABASE_URL) return staticEvents;
  return loadDbEvents();
}

export async function getPublishedEventsServer() {
  return (await getAllEventsServer()).filter((event) => event.status === "published");
}

export const getEventServer = cache(async (slug: string) => {
  // Dynamic segments can arrive URL-encoded when a title produced a Cyrillic slug.
  // Normalize before the exact PostgreSQL lookup so /events/<new-slug> is reliable.
  let normalizedSlug = slug;
  try { normalizedSlug = decodeURIComponent(slug); } catch {}

  // Public event routes resolve the requested slug directly from PostgreSQL.
  // An unrelated child-table problem can no longer hide the parent event.
  const stored = await loadDbEventBySlug(normalizedSlug);
  if (stored) return stored;
  return !process.env.DATABASE_URL ? staticEvents.find((event) => event.slug === normalizedSlug) : undefined;
});

/** Public cards need event content, not live reservations or sold-ticket counts. */
export async function getPublicEventCatalogServer(): Promise<AgayoEvent[]> {
  if (!process.env.DATABASE_URL) return staticEvents.filter((event) => event.status === "published");
  const sql = db();
  const rows = await sql`SELECT * FROM events e WHERE status='published' AND (to_jsonb(e)->>'deleted_at') IS NULL ORDER BY starts_at DESC`;
  const categories = await sql`
    SELECT c.event_id,c.category_key,c.name,c.price,c.note,c.sort_order
    FROM event_ticket_categories c JOIN events e ON e.id=c.event_id
    WHERE e.status='published' AND (to_jsonb(e)->>'deleted_at') IS NULL ORDER BY c.event_id,c.sort_order
  `;
  return rows.map((row) => eventFromRow(row, categories as any[], [], new Map()));
}

/** The landing needs a published program, without querying live ticket stock. */
export async function getPublicEventProgramServer(slug: string): Promise<AgayoEvent["program"]> {
  if (!process.env.DATABASE_URL) {
    return staticEvents.find((event) => event.slug === slug && event.status === "published")?.program ?? [];
  }
  const sql = db();
  const rows = await sql`
    SELECT p.time_label, p.title
    FROM event_program_items p JOIN events e ON e.id=p.event_id
    WHERE e.slug=${slug} AND e.status='published' AND (to_jsonb(e)->>'deleted_at') IS NULL
    ORDER BY p.sort_order
  `;
  return rows.map((row) => [String(row.time_label), String(row.title)] as [string, string]);
}

export async function getUpcomingEventServer() {
  return (await getAllEventsServer())
    .filter((event) => event.status === "published" && isEventOnOrAfterToday(event))
    .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))[0];
}
