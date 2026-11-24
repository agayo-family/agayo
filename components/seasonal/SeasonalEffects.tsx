'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { SeasonRoute } from '@/lib/seasonal/policy';
import { CharacterArt, GlobeArt } from './PixelArt';

export function SnowGlobe({ onImpact, onFinish }: { onImpact: () => void; onFinish: () => void }) {
  const finish = useRef(onFinish);
  finish.current = onFinish;
  useEffect(() => {
    const timer = window.setTimeout(() => finish.current(), 2600);
    return () => window.clearTimeout(timer);
  }, []);
  return <div className="s27-scene" aria-hidden="true">
    <div className="s27-globe" onAnimationStart={event => {
      if (event.target === event.currentTarget) performance.mark('s27-globe-start');
    }}>
      <GlobeArt />
      <svg className="s27-crack" viewBox="0 0 160 180"><path d="m80 24-8 30 18 14-14 25 16 18M90 68l26-10M76 93l-26 6" /></svg>
    </div>
    <div className="s27-fragments">
      {Array.from({ length: 16 }, (_, index) => <i key={index} style={{
        '--angle': `${index * 22.5}deg`,
        '--distance': `${105 + index % 4 * 45}px`,
        '--fragment-x': `${-32 - index % 4 * 19}px`,
        '--fragment-y': `${-32 - Math.floor(index / 4) * 15}px`,
      } as CSSProperties}><GlobeArt /></i>)}
    </div>
    <div className="s27-wave" onAnimationStart={onImpact} onAnimationEnd={onFinish} />
  </div>;
}

export function SnowAmbient({ settled, weak }: { settled: boolean; weak: boolean }) {
  return <div className={`s27-snow ${settled || weak ? 'is-settled' : ''}`} aria-hidden="true">
    {Array.from({ length: weak ? 8 : 24 }, (_, index) => <i key={index} style={{
      '--x': `${index % 2 ? 99 - (index * 7 % 11) * .65 : 1 + (index * 7 % 11) * .65}%`,
      '--y': `${9 + (index * 29 % 87)}%`,
      '--delay': `${-index * .11}s`,
      '--size': `${2 + index % 3}px`,
    } as CSSProperties} />)}
  </div>;
}

const characters = [
  ['Снеговик', 'Тут хранится кое-что тёплое.'],
  ['Зимняя птица', 'Своих видно и в темноте.'],
  ['Ёлочный дух', 'Главное не помещается в пиксели.'],
  ['Подарок', 'Встречи важнее экранов.'],
  ['Снежный зверёк', 'Следующая история ищет компанию.'],
] as const;

const discoveries: Partial<Record<SeasonRoute, number[]>> = {
  home: [0, 1, 2, 3, 4],
  gallery: [1, 4],
  account: [0, 3],
  ticket: [3],
  about: [2],
  event: [1],
};

export function CharacterDiscovery({ route }: { route: SeasonRoute }) {
  const [found, setFound] = useState<number | null>(null);
  const buttons = useRef<Record<number, HTMLButtonElement | null>>({});
  if (!discoveries[route]) return null;
  return <aside className="s27-discovery" aria-label="Зимние находки">
    <div className="s27-character-row">
      {discoveries[route].map(index => <button key={index}
        ref={element => { buttons.current[index] = element; }}
        type="button" aria-label={`Найти: ${characters[index][0]}`}
        aria-expanded={found === index} onClick={() => setFound(found === index ? null : index)}>
        <CharacterArt index={index} />
      </button>)}
    </div>
    {found !== null && <div className="s27-character-reply">
      <CharacterArt index={found} />
      <p role="status">{characters[found][1]}</p>
      <button type="button" aria-label="Закрыть находку" onClick={() => {
        buttons.current[found]?.focus();
        setFound(null);
      }}>×</button>
    </div>}
  </aside>;
}
