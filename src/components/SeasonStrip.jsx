import { useLayoutEffect, useRef } from 'react';
import { formatRaceLabel, formatShortDate, ordinal } from '../lib/format';

const shortName = (raceId) => formatRaceLabel(raceId).replace(/^GP\s+/, '');

// The season as a course: one stop per GP already raced, with SIMECQ's club rank.
// Replaces the race <select>; the yellow marker slides to the selected GP.
export function SeasonStrip({ races, selectedRaceId, onSelect }) {
  const stripRef = useRef(null);
  const listRef = useRef(null);
  const markerRef = useRef(null);
  const placedRef = useRef(false); // first placement is instant; later ones slide

  useLayoutEffect(() => {
    const list = listRef.current;
    const marker = markerRef.current;
    const active = list?.querySelector('[aria-current="true"]');
    if (!list || !marker || !active) return;
    const center = active.offsetLeft + active.offsetWidth / 2;
    const first = !placedRef.current;
    if (first) {
      marker.style.transition = 'none';
      marker.style.transform = `translateX(${center}px)`;
      void marker.offsetWidth; // commit the position before re-enabling the transition
      marker.style.transition = '';
      placedRef.current = true;
    } else {
      marker.style.transform = `translateX(${center}px)`;
    }
    // Scroll only the strip (scrollIntoView would also scroll the page sideways).
    const strip = stripRef.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    strip?.scrollTo({ left: center + list.offsetLeft - strip.clientWidth / 2, behavior: reduce || first ? 'auto' : 'smooth' });
  }, [selectedRaceId, races.length]);

  return (
    <nav className="season-strip" aria-label="Etapas da época" ref={stripRef}>
      <ol className="season-strip-list" ref={listRef}>
        {races.map((race) => {
          const rank = race.club_rankings.find((c) => c.simecq)?.posicao;
          const active = race.id === selectedRaceId;
          return (
            <li key={race.id}>
              <button
                type="button"
                className={`strip-btn${active ? ' active' : ''}`}
                aria-current={active ? 'true' : undefined}
                aria-label={`${formatRaceLabel(race.id)}, ${formatShortDate(race.event_date)}${rank ? `, SIMECQ em ${ordinal(rank)}` : ''}`}
                onClick={() => onSelect(race.id)}
              >
                <span className="strip-date">{formatShortDate(race.event_date)}</span>
                <span className="strip-dot" aria-hidden="true" />
                <span className="strip-rank">{rank ? ordinal(rank) : '—'}</span>
                <span className="strip-name">{shortName(race.id)}</span>
              </button>
            </li>
          );
        })}
        <li className="strip-marker" ref={markerRef} aria-hidden="true" />
      </ol>
    </nav>
  );
}
