'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { GlobeEffect, Snowfall, randomBetween } from './animation';
import { paintCharacter, replies } from './character-art';

export function SnowGlobe({ onImpact, onFinish }: { onImpact: () => void; onFinish: () => void }) {
  const view = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ onImpact, onFinish });
  useLayoutEffect(() => { callbacks.current = { onImpact, onFinish }; }, [onImpact, onFinish]);

  useEffect(() => {
    const canvas = view.current;
    if (!canvas) return;
    const effect = new GlobeEffect(canvas);
    const resize = () => effect.resize(canvas.clientWidth, canvas.clientHeight);
    resize();
    window.addEventListener('resize', resize, { passive: true });

    let frame = 0;
    let previous = performance.now();
    const update = (now: number) => {
      effect.frame(Math.min(.075, (now - previous) / 1000), () => callbacks.current.onImpact());
      previous = now;
      if (effect.finished) callbacks.current.onFinish();
      else frame = requestAnimationFrame(update);
    };
    performance.mark('s27-globe-start');
    frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={view} className="s27-scene" aria-hidden="true" />;
}

export function SnowAmbient({ weak, preview = false, page = '' }: { weak: boolean; preview?: boolean; page?: string }) {
  const view = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = view.current;
    if (!canvas) return;
    const effect = new Snowfall(canvas, preview ? .42 : weak ? .56 : 1);
    let clearAreas: { x: number; y: number; width: number; height: number }[] = [];
    let measure = true;
    const resize = () => {
      effect.sizeToView(canvas.clientWidth, canvas.clientHeight);
      measure = true;
    };
    const remeasure = () => { measure = true; };
    resize();
    window.addEventListener('resize', resize, { passive: true });
    if (!preview) {
      window.addEventListener('scroll', remeasure, { passive: true });
      window.addEventListener('focusin', remeasure);
      window.addEventListener('focusout', remeasure);
    }

    let frame = 0;
    let previous = performance.now();
    const update = (now: number) => {
      if (!preview && measure) {
        const protectedElements = document.querySelectorAll(
          '.ticket-qr-wrap,.profile-settings-section form,.auth-card,.profile-live-ticket,.profile-history-ticket-v134,.landing-action,input,textarea,select',
        );
        clearAreas = Array.from(protectedElements, element => element.getBoundingClientRect())
          .filter(rect => rect.width && rect.height && rect.bottom >= 0 && rect.top <= canvas.clientHeight)
          .map(rect => ({ x: rect.x - 6, y: rect.y - 6, width: rect.width + 12, height: rect.height + 12 }));
        measure = false;
      }
      effect.draw(Math.min(.075, (now - previous) / 1000), clearAreas);
      previous = now;
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', remeasure);
      window.removeEventListener('focusin', remeasure);
      window.removeEventListener('focusout', remeasure);
    };
  }, [weak, preview, page]);

  return <canvas ref={view} className={preview ? 's27-intro-snow' : 's27-snow'} aria-hidden="true" />;
}

type Reply = (typeof replies)[number];
type Peek = { reply: Reply; side: 'left' | 'right'; height: number };

function CharacterPeek({ peek }: { peek: Peek }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (canvas.current) paintCharacter(canvas.current, peek.reply.character);
    const element = panel.current;
    if (!element) return;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const obstacles = Array.from(document.querySelectorAll(
      '#main-content a, #main-content button:not([disabled]), #main-content h1, .s27-replay',
    ), node => node.getBoundingClientRect())
      .filter(rect => rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight);
    const opposite = peek.side === 'left' ? 'right' : 'left';

    for (const side of [peek.side, opposite]) {
      const left = side === 'left' ? 0 : document.documentElement.clientWidth - width;
      for (const bottom of [peek.height, 66, peek.height + 85, peek.height + 146]) {
        const top = innerHeight - bottom - height;
        const overlaps = obstacles.some(rect => left < rect.right + 8 && left + width > rect.left - 8
          && top < rect.bottom + 8 && top + height > rect.top - 8);
        if (top < 76 || overlaps) continue;
        element.dataset.side = side;
        element.style.setProperty('--s27-peek-bottom', bottom + 'px');
        element.dataset.ready = "true";
        return;
      }
    }
  }, [peek]);

  return <aside
    ref={panel}
    className="s27-discovery"
    data-side={peek.side}
    style={{ '--s27-peek-duration': peek.reply.line.length > 58 ? '6.3s' : '5.2s' } as CSSProperties}
    aria-label="Зимний персонаж"
  >
    <canvas ref={canvas} width="18" height="19" aria-hidden="true" />
    <p>{peek.reply.line}</p>
  </aside>;
}

export function CharacterDiscovery() {
  const [peek, setPeek] = useState<Peek | null>(null);

  useEffect(() => {
    let timeout = 0;
    let hide = 0;
    let previous: Reply | undefined;
    let remaining = replies.slice();

    function show() {
      if (!remaining.length) remaining = replies.slice();
      const different = remaining.filter(reply => reply.character !== previous?.character);
      const pool = different.length ? different : remaining;
      const reply = pool[Math.floor(Math.random() * pool.length)];
      remaining.splice(remaining.indexOf(reply), 1);
      previous = reply;
      setPeek({ reply, side: Math.random() > .5 ? 'right' : 'left', height: Math.max(100, Math.round(innerHeight * randomBetween(.13, .22))) });
      hide = window.setTimeout(() => setPeek(null), reply.line.length > 58 ? 6300 : 5200);
      timeout = window.setTimeout(show, randomBetween(25_000, 34_000));
    }

    timeout = window.setTimeout(show, randomBetween(2900, 4100));
    return () => {
      window.clearTimeout(timeout);
      window.clearTimeout(hide);
    };
  }, []);

  return peek && <CharacterPeek peek={peek} />;
}
