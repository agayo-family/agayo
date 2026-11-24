export const seasonConfig = {
  version: 'loading-2027-v1',
  enabled: process.env.NEXT_PUBLIC_AGAYO_SEASON === '1',
  intro: process.env.NEXT_PUBLIC_AGAYO_INTRO !== '0',
  globe: process.env.NEXT_PUBLIC_AGAYO_GLOBE !== '0',
  snow: process.env.NEXT_PUBLIC_AGAYO_SNOW !== '0',
  characters: process.env.NEXT_PUBLIC_AGAYO_CHARACTERS !== '0',
  startsAt: process.env.NEXT_PUBLIC_AGAYO_SEASON_START || null,
  endsAt: process.env.NEXT_PUBLIC_AGAYO_SEASON_END || null,
  timeZone: 'Europe/Moscow',
};
export type SeasonConfig = typeof seasonConfig;

function boundary(value: string | null, fallback: number) {
  if (!value) return fallback;
  return /T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? Date.parse(value) : NaN;
}

export function seasonEnabled(config = seasonConfig, now = Date.now()) {
  if (!config.enabled) return false;
  return now >= boundary(config.startsAt, -Infinity) && now < boundary(config.endsAt, Infinity);
}

const newYear = Date.parse('2027-01-01T00:00:00+03:00');

export function afterNewYear(now = Date.now()) {
  return now >= newYear;
}

export function nextSeasonBoundary(config: SeasonConfig, now: number) {
  return Math.min(...[boundary(config.startsAt, Infinity), boundary(config.endsAt, Infinity), newYear].filter(value => value > now));
}

export function staticSeason(query: { preview?: unknown } = {}) {
  return query.preview === undefined && seasonEnabled() ? 'frozen' : undefined;
}
