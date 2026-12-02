'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { SnowAmbient } from './SeasonalEffects';

const stages = ['SAVING MEMORIES...', 'LOADING NEW MOMENTS...', 'PREPARING 2027...', 'NEW CHAPTER UNLOCKED'];

export default function LoadingIntro({ finish }: { finish: () => void }) {
  const [progress, setProgress] = useState(0);
  const [ending, setEnding] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const skip = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    skip.current?.focus({ preventScroll: true });
    const start = performance.now();
    let frame = 0;
    performance.mark('s27-intro-start');
    const tick = (now: number) => {
      const elapsed = now - start;
      setProgress(Math.min(100, Math.floor(elapsed * 100 / 2260)));
      if (elapsed >= 2660) setEnding(true);
      if (elapsed >= 2940) finish();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [finish]);

  const stage = Math.min(3, Math.floor(progress * 3 / 100));
  return <dialog
    ref={dialog}
    className={ending ? 's27-intro is-ending' : 's27-intro'}
    aria-label="Вступление Loading… 2027"
    onCancel={event => {
      event.preventDefault();
      finish();
    }}
  >
    <SnowAmbient weak={false} preview />
    <button ref={skip} type="button" onClick={finish} className="s27-skip">Пропустить</button>
    <div className="s27-intro-copy" aria-hidden="true">
      <p className="s27-intro-eyebrow">NEXT CHAPTER</p>
      <div className={progress === 100 ? 's27-intro-title is-year' : 's27-intro-title'}>
        <span className="s27-intro-loading">Loading<span>...</span></span>
        <span className="s27-intro-year">2<span>0</span>27<i /></span>
      </div>
      <div className="s27-progress"><i style={{ transform: 'scaleX(' + progress / 100 + ')' }} /></div>
      <div className="s27-intro-info"><span>{stages[stage]}</span><span className="s27-intro-percent">{progress}%</span></div>
    </div>
    <p className="s27-intro-date" aria-hidden="true">31.12.2026 / 01.01.2027</p>
    <span className="s27-sr">Зимнее вступление. Нажми «Пропустить» или Escape, чтобы перейти к сайту.</span>
  </dialog>;
}
