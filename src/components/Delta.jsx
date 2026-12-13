import { formatDeltaSeconds } from '../lib/format';

// Season-over-season deltas (computed in update_data.py, see `prev_season`).
export const DeltaPos = ({ prev }) => {
  if (!prev) return <span className="delta delta-none">—</span>;
  const d = prev.delta_posicao;
  if (d === 0) return <span className="delta delta-eq" title={`Igual: ${prev.posicao}.º na época anterior`}>= 0</span>;
  return (
    <span className={`delta ${d > 0 ? 'delta-up' : 'delta-down'}`} title={`${prev.posicao}.º na época anterior`}>
      {d > 0 ? '▲' : '▼'} {Math.abs(d)}
    </span>
  );
};

export const DeltaTime = ({ prev }) => {
  if (!prev) return <span className="delta delta-none">—</span>;
  const d = prev.delta_tempo_s;
  if (d === null || d === undefined) {
    // hidden when the distance changed: a new course for this GP, or a new escalão band
    if (prev.percurso_alterado) {
      return <span className="delta delta-none" title={`Época anterior: ${prev.tempo} (percurso diferente)`}>—</span>;
    }
    return prev.mudou_escalao
      ? <span className="delta-tag" title={`Época anterior: ${prev.escalao} (outra distância)`}>↑ escalão</span>
      : <span className="delta delta-none">—</span>;
  }
  const title = prev.mudou_escalao
    ? `Época anterior: ${prev.tempo} em ${prev.escalao} (mesmo percurso)`
    : `Época anterior: ${prev.tempo}`;
  return (
    <span className={`delta ${d < 0 ? 'delta-up' : d > 0 ? 'delta-down' : 'delta-eq'}`} title={title}>
      {formatDeltaSeconds(d)}
    </span>
  );
};

// Line under a club score: change vs the same GP last season
// (`club_prev_season`, computed in update_data.py). Positive delta = better.
const formatPoints = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace('.', ',');

export const KpiVsPrev = ({ delta, unit, prevText, title }) => {
  if (delta === null || delta === undefined) return null;
  const cls = delta > 0 ? 'delta-up' : delta < 0 ? 'delta-down' : 'delta-eq';
  const value = delta === 0 ? '= igual' : `${delta > 0 ? '▲' : '▼'} ${formatPoints(Math.abs(delta))}${unit ? ` ${unit}` : ''}`;
  return (
    <div className="kpi-vs" title={title}>
      <span className={`delta ${cls}`}>{value}</span>
      <span>vs época anterior ({prevText})</span>
    </div>
  );
};
