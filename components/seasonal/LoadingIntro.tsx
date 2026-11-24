'use client';

import { useLayoutEffect, useRef, useState } from 'react';

const progressMs = 2300;
const introMs = 2600;

export default function LoadingIntro({ finish }: { finish: () => void }) {
  const [progress, setProgress] = useState(0);
  const skip = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const main = document.getElementById('main-content');
    const previousInert = main?.inert ?? false;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    if (main) main.inert = true;
    document.body.style.overflow = 'hidden';
    skip.current?.focus({ preventScroll: true });
    const started = performance.now();
    let frame = 0;
    performance.mark('s27-intro-start');
    const tick = (now: number) => {
      const elapsed = now - started;
      setProgress(Math.min(100, Math.floor(elapsed * 100 / progressMs)));
      if (elapsed >= introMs) finish();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (main) main.inert = previousInert;
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus !== document.body && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      } else if (main?.isConnected) {
        const previousTabIndex = main.getAttribute('tabindex');
        main.tabIndex = -1;
        main.focus({ preventScroll: true });
        if (previousTabIndex === null) main.removeAttribute('tabindex');
        else main.setAttribute('tabindex', previousTabIndex);
      }
    };
  }, [finish]);

  return <div className="s27-intro" role="dialog" aria-modal="true" aria-label="Вступление Loading" onKeyDown={event => {
    if (event.key === 'Escape') finish();
    if (event.key === 'Tab') event.preventDefault();
  }}>
    <button ref={skip} type="button" onClick={finish} className="s27-skip">Пропустить</button>
    <div className="s27-intro-copy" aria-hidden="true">
      <p>Loading...</p>
      <div className="s27-progress"><i style={{ transform: 'scaleX(' + progress / 100 + ')' }} /></div>
      <span>{progress}%</span>
      <div className="s27-intro-year">{progress === 100 ? '2027' : '\u00a0'}</div>
      <small>{progress < 35 ? 'Сохраняем моменты' : progress < 75 ? 'Готовим новые встречи' : 'Следующая глава'}</small>
    </div>
    <span className="s27-sr">Зимнее вступление. Нажми «Пропустить» или Escape, чтобы перейти к сайту.</span>
  </div>;
}
