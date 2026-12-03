import { ordinal } from '../lib/format';

// Position badge; 1.º/2.º/3.º get a podium colour.
export function Position({ value }) {
  if (value === null || value === undefined || value === 9999) return <span className="pos muted">—</span>;
  const podium = value >= 1 && value <= 3 ? ` pos-${value}` : '';
  return <span className={`pos${podium}`}>{ordinal(value)}</span>;
}
