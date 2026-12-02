// Minimal hash routing so views can be shared/bookmarked:
//   #/2026-27/etapa/gp-milha-de-queijas-1
//   #/2026-27/geral
//   #/2026-27/atleta/claudio-torrinha
import { useCallback, useSyncExternalStore } from 'react';

export const TABS = { etapa: 'race', geral: 'overall', atleta: 'athlete' };
const TAB_SLUGS = Object.fromEntries(Object.entries(TABS).map(([slug, tab]) => [tab, slug]));

// athlete_key 'claudio torrinha' -> 'claudio-torrinha'
export const athleteSlug = (key) => (key ? String(key).trim().replace(/\s+/g, '-') : '');

export function parseHash(hash) {
  const [season, tabSlug, detail] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  return {
    season: /^\d{4}-\d{2}$/.test(season || '') ? season : null,
    tab: TABS[tabSlug] || null,
    detail: detail || null,
  };
}

export function buildHash({ season, tab, detail }) {
  const parts = [season, TAB_SLUGS[tab] || 'etapa'];
  if (detail) parts.push(detail);
  return `#/${parts.map(encodeURIComponent).join('/')}`;
}

const subscribe = (callback) => {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
};

// Current route + navigate(); every navigation is a history entry, so "back" works.
export function useHashRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const navigate = useCallback((route) => {
    window.location.hash = buildHash(route);
  }, []);
  return [parseHash(hash), navigate];
}

export const shareUrlFor = (route) =>
  `${window.location.origin}${window.location.pathname}${buildHash(route)}`;
