import SiteHeader from "@/components/SiteHeader";
import CheckoutStatus from "@/components/CheckoutStatus";
import { staticSeason } from '@/lib/seasonal/config';

export default async function CheckoutSuccessPage({ searchParams }: { searchParams: Promise<{ order?: string; preview?: string }> }) {
  const query = await searchParams;
  return (
    <main id="main-content" className="inner-page checkout-success-page" data-season-view="checkout" data-season={staticSeason(query)}>
      <SiteHeader />
      <CheckoutStatus orderPublicId={query.order} />
    </main>
  );
}
