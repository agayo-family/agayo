import LoadingArt from "@/components/LoadingArt";
import SiteHeader from "@/components/SiteHeader";
import LoadingArtwork from "@/components/seasonal/LoadingArtwork";
import { seasonConfig, seasonEnabled } from "@/lib/seasonal/config";

export default function Loading() {
  if (seasonEnabled()) {
    return (
      <main id="main-content" className="s27-loading-page" data-season-loading>
        {seasonConfig.intro && <LoadingArtwork />}
        <p className={seasonConfig.intro ? "s27-sr" : undefined} role="status">Загружаем страницу AGAYO</p>
      </main>
    );
  }
  return <main id="main-content" className="agayo-loading-page"><SiteHeader /><LoadingArt /></main>;
}
