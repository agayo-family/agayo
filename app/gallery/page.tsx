import SeasonalCopy from "@/components/seasonal/SeasonalCopy";
import Link from "next/link";
import GalleryExperience from "@/components/GalleryExperience";
import SiteHeader from "@/components/SiteHeader";
import { getPublicCatalog, getPublicPhotoPage } from "@/lib/server/public-content";
import type { Metadata } from "next";
import { getPublicPhotoPageServer } from '@/lib/server/media';

export const revalidate = 60;
export const metadata: Metadata = { title: "Галерея", alternates: { canonical: "/gallery" } };
export default async function GalleryPage() {
  let notice='';
  const [events, photoPage] = await Promise.all([getPublicCatalog(), getPublicPhotoPage().catch(async()=>{
    notice='Внешний альбом временно недоступен. Показываем загруженные фотографии; попробуй обновить страницу позже.';
    return getPublicPhotoPageServer();
  })]);
  const publishedEvents = events.map((event) => ({ slug:event.slug,title:event.title,dateLabel:event.dateLabel,startsAt:event.startsAt,city:event.city }));
  return (
    <main id="main-content" className="inner-page gallery-page-v2">
      <SiteHeader />
      <div className="inner-wrap gallery-wrap-v2">
        <section className="gallery-hero-v2">
          <div className="section-label">02 / ГАЛЕРЕЯ</div>
          <h1 className="inner-title"><SeasonalCopy winter={<>2026 ОСТАЁТСЯ<br />В КАДРЕ</>}>МЫ ЭТО<br />ПОМНИМ</SeasonalCopy></h1>
          <div className="gallery-hero-copy">
            <p><SeasonalCopy winter="Сохрани вечер, в который хочется вернуться. 2027 уже загружается." january="Сохрани вечер, в который хочется вернуться. В 2027 уже началась новая глава.">Не просто фотографии. Архив вечеров, людей и моментов, которые остались с нами.</SeasonalCopy></p>
            <span>НАЙДИ СВОЙ ВЕЧЕР ↓</span>
          </div>
        </section>

        <GalleryExperience photos={photoPage.photos} total={photoPage.total} publishedEvents={publishedEvents} notice={notice} />

        <section className="gallery-memory-cta">
          <div className="section-label">ТВОЙ АРХИВ</div>
          <h2>ТЫ БЫЛ<br />ЗДЕСЬ?</h2>
          <div>
            <p>Сохраняй любимые кадры. Они собираются в твоём профиле и останутся частью твоей истории AGAYO.</p>
            <Link className="button-link" href="/profile/favorites">МОИ ИЗБРАННЫЕ <span>↗</span></Link>
          </div>
        </section>
      </div>
    </main>
  );
}
