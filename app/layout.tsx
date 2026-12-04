import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./v13_3.css";
import "./v13_4.css";
import "./site-audit.css";
import "./experience.css";
import SeasonalExperience from "@/components/seasonal/SeasonalExperience";
import "./seasonal-2027.css";
import PublicMotion from "@/components/PublicMotion";
import HalloweenSoundGate from "@/components/HalloweenSoundGate";
import { siteOrigin } from "@/lib/site";
import LoadingArtwork from "@/components/seasonal/LoadingArtwork";
import { startupIntroCss, startupIntroScript } from "@/lib/seasonal/startup-intro";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: "AGAYO — создавай воспоминания", template: "%s — AGAYO" },
  openGraph: { type: "website", locale: "ru_RU", siteName: "AGAYO", title: "AGAYO — создавай воспоминания", description: "Вечеринки, концерты и клабшоу в Йошкар-Оле. Мы — свои.", images: [{ url: "/events/vernite-lampovost-poster.jpg" }] },
  twitter: { card: "summary_large_image" },
  description: "AGAYO — события для тех, кто хочет прожить молодость так, чтобы её захотелось вспомнить.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0C",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const startup = startupIntroScript();
  return (
    <html lang="ru" suppressHydrationWarning={Boolean(startup)}>
      {startup && <head>
        <style>{startupIntroCss}</style>
        <script id="agayo-season-startup" dangerouslySetInnerHTML={{ __html: startup }} />
      </head>}
      <body>
        {startup && <div className="s27-startup-intro">
          <LoadingArtwork />
          <p className="s27-sr" role="status">Загружаем страницу AGAYO</p>
        </div>}
        <SeasonalExperience><PublicMotion /><HalloweenSoundGate />{children}</SeasonalExperience>
      </body>
    </html>
  );
}
