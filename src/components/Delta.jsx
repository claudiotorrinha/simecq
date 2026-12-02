import { formatDeltaSeconds } from '../lib/format';

// Season-over-season deltas (computed in update_data.py, see `prev_season`).
export const DeltaPos = ({ prev }) => {
  if (!prev) return <span className="delta delta-none">—</span>;
  const d = prev.delta_posicao;
  if (d === 0) return <span className="delta delta-eq" title={`Igual: ${prev.posicao}º na época anterior`}>= 0</span>;
  return (
    <span className={`delta ${d > 0 ? 'delta-up' : 'delta-down'}`} title={`${prev.posicao}º na época anterior`}>
      {d > 0 ? '▲' : '▼'} {Math.abs(d)}
    </span>
  );
};

export const DeltaTime = ({ prev }) => {
  if (!prev) return <span className="delta delta-none">—</span>;
  const d = prev.delta_tempo_s;
  if (d === null || d === undefined) {
    // only hidden when the escalão change also changed the distance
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
