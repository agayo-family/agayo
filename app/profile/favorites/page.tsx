import FavoritesGrid from "@/components/FavoritesGrid";
import SiteHeader from "@/components/SiteHeader";
import { staticSeason } from '@/lib/seasonal/config';

export default async function FavoritesPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  return <main id="main-content" className="inner-page" data-season-view="account" data-season={staticSeason(await searchParams)}><SiteHeader /><div className="inner-wrap"><span className="s27-caption">Loading... 2027</span><div className="section-label">ПРОФИЛЬ / ИЗБРАННОЕ</div><h1 className="inner-title">ТВОИ<br />ФОТО</h1><FavoritesGrid /></div></main>;
}
