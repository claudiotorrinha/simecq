// Pure formatting / ordering helpers shared by the views.

// '2026-27' -> '26/27'
export const formatSeason = (season) => (season ? `${season.slice(2, 4)}/${season.slice(5, 7)}` : '');

// Athlete identity: normalized name (dorsals change every season). Falls back to dorsal for old data.
export const athleteId = (athlete) => athlete?.athlete_key || athlete?.dorsal;

const MONTHS_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const LOWERCASE_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'a', 'e']);
// Slugs lose accents; restore the ones that show up in GP names.
const WORD_LABELS = { leiao: 'Leião', estadio: 'Estádio', tercena: 'Tercena' };

// 'gp-milha-de-queijas-1' -> 'GP Milha de Queijas' (the site adds -1, -2… when a slug is reused)
export const formatRaceLabel = (raceId) => {
  const label = raceId
    .replace(/^(gp|grande-premio)-/i, '')
    .replace(/-\d+$/, '')
    .split('-')
    .map((segment, i) => (
      WORD_LABELS[segment]
      || (i > 0 && LOWERCASE_WORDS.has(segment) ? segment : segment.charAt(0).toUpperCase() + segment.slice(1))
    ))
    .join(' ');

  return `GP ${label}`;
};

// Season-over-season deltas (computed in update_data.py, see `prev_season`).
export const formatDeltaSeconds = (value) => {
  const abs = Math.abs(value);
  const text = abs >= 60
    ? `${Math.floor(abs / 60)}:${(abs % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`
    : `${abs.toFixed(1).replace('.', ',')} s`;
  return `${value < 0 ? '−' : '+'}${text}`;
};

export const formatEventDate = (value) => {
  if (!value) return 'Data por confirmar';

  const [day, month, year] = value.split('/');
  if (!day || !month || !year) return value;

  const monthLabel = MONTHS_PT[Number(month) - 1];
  if (!monthLabel) return value;

  return `${Number(day)} ${monthLabel} ${year}`;
};

export const shortenEscalaoLabel = (value) =>
  value
    .replace(/\s*-\s*Femininos?/gi, ' F')
    .replace(/\s*-\s*Masculinos?/gi, ' M')
    .replace(/\bFemininos?\b/gi, 'F')
    .replace(/\bMasculinos?\b/gi, 'M');

export const formatAthleteWithDorsal = (athlete) => {
  if (!athlete) return '';
  const name = athlete.nome || '';
  return athlete.dorsal ? `${name} (${athlete.dorsal})` : name;
};

export const parseRaceTime = (value) => {
  if (!value) return Number.POSITIVE_INFINITY;

  const [hours = '0', minutes = '0', seconds = '0', milliseconds = '0'] = value
    .replace(/s$/i, '')
    .split(':');

  return (
    Number(hours) * 60 * 60 * 1000 +
    Number(minutes) * 60 * 1000 +
    Number(seconds) * 1000 +
    Number(milliseconds)
  );
};

const getEscalaoAge = (esc) => {
  const e = esc.toLowerCase();
  if (e.includes('sub')) {
    const m = e.match(/sub[ -]?(\d+)/);
    return m ? parseInt(m[1]) : 0;
  }
  if (e.includes('sen') || e.includes('sén')) return 30;
  const m = e.match(/[mfv](et)?\s*-?\s*(\d+)/i);
  if (m) return parseInt(m[2]);
  return 99;
};

export const compareEscalao = (a, b) => {
  const ageA = getEscalaoAge(a);
  const ageB = getEscalaoAge(b);
  if (ageA !== ageB) return ageA - ageB;
  return a.localeCompare(b);
};

// '2026-12-02T18:37:00+00:00' -> '2 dez 2026, 18:37' (Lisbon time)
const UPDATED_AT_FORMAT = new Intl.DateTimeFormat('pt-PT', {
  day: 'numeric', month: 'numeric', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Lisbon',
});
export const formatUpdatedAt = (iso) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const parts = Object.fromEntries(UPDATED_AT_FORMAT.formatToParts(date).map((p) => [p.type, p.value]));
  return `${Number(parts.day)} ${MONTHS_PT[Number(parts.month) - 1]} ${parts.year}, ${parts.hour}:${parts.minute}`;
};

// 6 -> '6.º' (PT-PT ordinal)
export const ordinal = (n) => (n === null || n === undefined || n === '' ? '—' : `${n}.º`);

// 1234.5 -> '1 234,5'
const NUMBER_FORMAT = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 });
export const formatNumber = (n) => (n === null || n === undefined ? '—' : NUMBER_FORMAT.format(n));

// '01/12/2026' -> 'Domingo, 1 de dezembro de 2026'
const LONG_DATE_FORMAT = new Intl.DateTimeFormat('pt-PT', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});
export const formatLongDate = (value) => {
  const [day, month, year] = (value || '').split('/').map(Number);
  if (!day || !month || !year) return formatEventDate(value);
  const text = LONG_DATE_FORMAT.format(new Date(Date.UTC(year, month - 1, day)));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// '01/12/2026' -> '1 dez'
export const formatShortDate = (value) => {
  const [day, month] = (value || '').split('/');
  const monthLabel = MONTHS_PT[Number(month) - 1];
  return day && monthLabel ? `${Number(day)} ${monthLabel}` : '';
};
