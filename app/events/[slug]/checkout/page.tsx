import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import CheckoutExperience from "@/components/CheckoutExperience";
import { getEventServer } from "@/lib/server/events";
import { getEventCatalogBadge } from "@/lib/events";
import { staticSeason } from '@/lib/seasonal/config';

export const dynamic = "force-dynamic";
export const metadata = { title: "Покупка билета", robots: { index: false, follow: false } };

export default async function CheckoutPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ category?: string; preview?: string }> }) {
  const { slug } = await params;
  const query = await searchParams;
  const event = await getEventServer(slug);
  if (!event || event.status !== "published" || getEventCatalogBadge(event) !== "tickets" || event.tickets.filter((ticket) => !ticket.soldOut).length === 0) notFound();
  if (!event) return null;
  return <main id="main-content" className="inner-page checkout-page" data-season-view="checkout" data-season={staticSeason(query)}><SiteHeader /><section className="checkout-shell"><span className="s27-caption">Loading... 2027</span><div className="section-label">ПОКУПКА / {event.title}</div><CheckoutExperience event={event} initialCategory={query.category} /></section></main>;
}
