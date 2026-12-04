import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SeasonalCopy from "@/components/seasonal/SeasonalCopy";
import SiteHeader from "@/components/SiteHeader";
import UpcomingAgenda from "@/components/UpcomingAgenda";
import HomePhotos from "@/components/HomePhotos";
import { partitionEvents } from "@/lib/events";
import { seasonEnabled } from "@/lib/seasonal/config";
import { getPublicCatalog, getHomePhotos } from "@/lib/server/public-content";
import "./landing.css";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const upcoming = partitionEvents(await getPublicCatalog()).upcoming[0];
  const title = "AGAYO — создавай воспоминания";
  const description = "Вечеринки, концерты и клабшоу AGAYO в Йошкар-Оле. Афиша ближайших встреч, билеты и фотографии. Мы — свои.";
  return {
    title: { absolute: title }, description, alternates: { canonical: "/" },
    openGraph: {
      type: "website", locale: "ru_RU", siteName: "AGAYO", url: "/", title, description,
      images: [{ url: upcoming?.posterImage ?? upcoming?.heroImage ?? "/events/vernite-lampovost-poster.jpg" }],
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function Home() {
  const [catalog, photos] = await Promise.all([getPublicCatalog(), getHomePhotos().catch(() => [])]);
  const { upcoming } = partitionEvents(catalog);
  const nearest = upcoming[0];
  const cover = nearest?.posterImage || nearest?.heroImage;
  const campaign = seasonEnabled();
  const copy = campaign
    ? { kicker: "AGAYO FAMILY", heroClosing: "До встречи на танцполе.", teamLabel: "01 / КОМАНДА", footer: "AGAYO FAMILY" }
    : { kicker: "AGAYO FAMILY / МЫ — СВОИ", heroClosing: "AGAYO — мы свои.", teamLabel: "01 / МЫ — СВОИ", footer: "Мы — свои" };
  const agendaHref = upcoming.length ? "#upcoming-events" : "/events";

  return (
    <main id="main-content" className="home-page event-landing" data-season-campaign={campaign ? "true" : undefined}>
      <SiteHeader overlay />
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <div className="landing-kicker"><span className="landing-live-dot" aria-hidden="true" />{copy.kicker}</div>
          <h1 id="landing-title">
            <SeasonalCopy
              winter={<>Новый год<br />загружается.<br /><span>Воспоминания<br />остаются.</span></>}
              january={<>2027 уже<br />начался.<br /><span>Воспоминания<br />остаются.</span></>}
            >
              СОЗДАВАЙ<br />ВОСПОМИНАНИЯ,<br /><span>А НЕ ПРОВАЛЫ<br />В ПАМЯТИ.</span>
            </SeasonalCopy>
          </h1>
          <p className="landing-hero-meta">
            <SeasonalCopy
              winter={<>2026 ещё не закончился.<br />Ещё один вечер до полуночи.</>}
              january={<>Первый вечер новой главы.<br />Увидимся на танцполе.</>}
            >
              Музыка. Люди. Твой вечер.<br />{copy.heroClosing}
            </SeasonalCopy>
          </p>
          <div className="landing-actions">
            <Link className="button-link button-link-accent" href={agendaHref}>Афиша и билеты <span aria-hidden="true">↗</span></Link>
            <Link className="landing-secondary-link" href="/gallery">Как это было <span aria-hidden="true">↗</span></Link>
          </div>
          <a className="button-link landing-action landing-telegram-link" href="https://t.me/aga_yo">AGAYO в Telegram <span className="landing-action-arrow" aria-hidden="true">↗</span></a>
        </div>
        {cover && <div className="landing-hero-backdrop"><Image src={cover} alt={`Афиша ближайшего мероприятия: ${nearest.title}`} fill priority sizes="100vw" className="landing-poster-image" /></div>}
        <div className="landing-hero-foot"><span>ПРОЖИВИ ЭТОТ ВЕЧЕР</span><Link href={agendaHref} aria-label="Перейти к афише">↓</Link><span>ЙОШКАР-ОЛА</span></div>
      </section>

      <section className="landing-team section-pad" aria-labelledby="landing-team-title">
        <span className="section-label">{copy.teamLabel}</span>
        <div>
          <h2 id="landing-team-title"><SeasonalCopy winter="СОБЕРЁМСЯ ЕЩЁ РАЗ." january="УВИДИМСЯ В 2027.">МЫ — СВОИ.</SeasonalCopy></h2>
          <p><SeasonalCopy
            winter="Собираемся вместе в последний раз в этом году. Увидимся и на следующем уровне."
            january="Открываем новый год вместе. Увидимся на следующем уровне."
          >Создаём вечера, которые сами хотели бы прожить. Познакомься с людьми, которые стоят за AGAYO.</SeasonalCopy></p>
          <Link className="text-link" href="/about">Познакомиться с командой <span aria-hidden="true">↗</span></Link>
        </div>
      </section>
      <UpcomingAgenda events={upcoming.map(({ slug, title, startsAt, endsAt, dateLabel, timeLabel, ageLabel, venue, city, posterImage, heroImage, salesState, ticketTheme, tickets }) => ({ slug, title, startsAt, endsAt, dateLabel, timeLabel, ageLabel, venue, city, posterImage, heroImage, salesState, ticketTheme, tickets: tickets.map(({ price }) => ({ price })) }))} />
      {!upcoming.length && <section className="landing-empty section-pad"><div className="section-label">02 / АФИША</div><h2>НОВЫЙ ВЕЧЕР<br />ВПЕРЕДИ.</h2><p>Готовим следующую встречу. Анонс и билеты появятся здесь.</p><Link className="text-link" href="/events">Наши события <span aria-hidden="true">↗</span></Link></section>}
      <HomePhotos photos={photos} />

      <section className="landing-final section-pad">
        <div className="section-label">ДО ВСТРЕЧИ</div>
        <h2><SeasonalCopy winter={<>УВИДИМСЯ<br />В 2027.</>}>УВИДИМСЯ<br />НА AGAYO.</SeasonalCopy></h2>
        <p><SeasonalCopy winter="В следующую главу собираемся вместе.">Выбери вечер. Дальше встретимся вживую.</SeasonalCopy></p>
        <Link className="button-link button-link-accent landing-action landing-action-primary" href={agendaHref}>Выбрать событие <span className="landing-action-arrow" aria-hidden="true">↗</span></Link>
      </section>
      <footer className="footer"><div><div className="footer-brand">AGAYO<span className="brand-dot">.</span></div><p>Проживи так, чтобы вспомнить.</p><p>ИП Ергин Сергей Валентинович · ИНН 121524098311</p></div><div className="footer-links"><Link href="/events">Мероприятия</Link><Link href="/gallery">Галерея</Link><Link href="/about">О нас</Link><Link href="/profile" prefetch={false}>Профиль</Link><Link href="/legal">Правовая информация</Link></div><div className="footer-bottom"><span>{copy.footer}</span><span>© AGAYO 2023–{new Date().getFullYear()}</span></div></footer>
    </main>
  );
}
