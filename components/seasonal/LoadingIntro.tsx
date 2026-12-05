'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { releaseStartupIntro, startupIntroHasExpired } from '@/lib/seasonal/startup-intro';
import LoadingArtwork from './LoadingArtwork';

export default function LoadingIntro({ finish, children }: { finish: () => void; children?: ReactNode }) {
  const [progress, setProgress] = useState(0);
  const [ending, setEnding] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (startupIntroHasExpired() || typeof element.showModal !== 'function') {
      releaseStartupIntro();
      finish();
      return;
    }
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    releaseStartupIntro();
    let previous: number | null = null;
    let elapsed = 0;
    let frame = 0;
    const resetFrameClock = () => { previous = null; };
    document.addEventListener('visibilitychange', resetFrameClock);
    performance.mark('s27-intro-start');
    const tick = (now: number) => {
      if (!document.hidden) {
        // A stalled first render or a background tab must not consume the intro.
        if (previous !== null) elapsed += Math.min(now - previous, 100);
        previous = now;
        setProgress(Math.min(100, Math.floor(elapsed * 100 / 2260)));
        if (elapsed >= 2660) setEnding(true);
      }
      if (elapsed >= 2940) finish();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', resetFrameClock);
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [finish]);

  return <dialog
    ref={dialog}
    className={ending ? 's27-intro is-ending' : 's27-intro'}
    aria-label="Вступление Loading… 2027"
    aria-describedby="s27-intro-description"
    closedby="none"
    onCancel={event => event.preventDefault()}
  >
    {children}
    <LoadingArtwork progress={progress} />
    <span id="s27-intro-description" className="s27-sr">Сайт откроется после завершения заставки.</span>
  </dialog>;
}
