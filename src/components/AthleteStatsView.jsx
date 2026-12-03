import { useState } from 'react';
import { Link2, Check } from 'lucide-react';
import { ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from 'recharts';
import logo from '../assets/logo_simecq.png';
import { athleteSlug } from '../lib/route';
import { formatSeason, athleteId, formatRaceLabel, formatDeltaSeconds, shortenEscalaoLabel, formatAthleteWithDorsal, compareEscalao, ordinal, formatNumber } from '../lib/format';
import { tooltipTheme, tooltipLabelStyle, tooltipItemStyle, axisTick } from '../lib/chartTheme';
import { DeltaPos, DeltaTime } from './Delta';
import { TableScroll } from './TableScroll';
import { Position } from './Medal';

const shortRace = (raceId) => formatRaceLabel(raceId).replace(/^GP\s+/, '');

function PrevSeason({ summary, athlete }) {
  if (!summary) {
    return <p className="section-note">Sem registo deste atleta no Troféu na época anterior.</p>;
  }
  const n = summary.gps_comparaveis;
  const avg = summary.media_delta_posicao;
  const avgText = avg !== null && avg !== undefined ? formatNumber(Math.round(Math.abs(avg) * 10) / 10) : null;
  const t = summary.media_delta_tempo_s;
  return (
    <div className="prev-grid">
      <div className="prev-item">
        <div className="prev-label">Final da época anterior</div>
        <div className="prev-value">{summary.posicao_escalao ? ordinal(summary.posicao_escalao) : '—'}</div>
        <div className="prev-note">
          {summary.escalao ? `${shortenEscalaoLabel(summary.escalao)}, ${Math.round(summary.pontos)} pts, ` : ''}
          {summary.participacoes} {summary.participacoes === 1 ? 'etapa' : 'etapas'}
        </div>
      </div>
      <div className="prev-item">
        <div className="prev-label">Mesmo GP, lugar</div>
        {!n || avgText === null ? (
          <>
            <div className="prev-value">—</div>
            <div className="prev-note">Ainda sem GPs repetidos esta época</div>
          </>
        ) : (
          <>
            <div className="prev-value">
              {avg > 0 ? <span className="delta-up">▲ {avgText}</span>
                : avg < 0 ? <span className="delta-down">▼ {avgText}</span>
                  : <span className="delta-eq">= 0</span>}
            </div>
            <div className="prev-note">
              {avg === 0 ? 'Mesmo lugar' : `${avg > 0 ? 'Lugares ganhos' : 'Lugares perdidos'}${n > 1 ? ' em média' : ''}`}
              {`, melhor em ${summary.melhorou_posicao} de ${n} ${n === 1 ? 'GP' : 'GPs'}`}
            </div>
          </>
        )}
      </div>
      <div className="prev-item">
        <div className="prev-label">Mesmo GP, tempo</div>
        <div className="prev-value">
          {t !== null && t !== undefined
            ? <span className={t < 0 ? 'delta-up' : t > 0 ? 'delta-down' : 'delta-eq'}>{formatDeltaSeconds(t)}</span>
            : '—'}
        </div>
        <div className="prev-note">
          {t !== null && t !== undefined
            ? 'Diferença média (negativo é mais rápido)'
            : summary.escalao && summary.escalao !== athlete.escalao
              ? 'Mudou de escalão e de distância'
              : 'Sem tempos comparáveis'}
        </div>
      </div>
    </div>
  );
}

// `athleteSlug` (from the URL) and `onSelectAthlete` come from App's hash routing.
export function AthleteStatsView({ data, athleteSlug: routeSlug, onSelectAthlete, shareUrl }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const athletes = [...data.best_athletes].sort((a, b) => a.nome.localeCompare(b.nome));
  const query = searchQuery.trim().toLowerCase();
  const filteredAthletes = athletes.filter(a =>
    a.nome.toLowerCase().includes(query) ||
    a.escalao.toLowerCase().includes(query) ||
    (query && a.dorsal?.toString().includes(query))
  );

  // Derived selection: a search with a single match selects it; otherwise the
  // athlete in the URL, if it is still in the filtered list.
  const routeAthlete = filteredAthletes.find(a => athleteSlug(athleteId(a)) === routeSlug);
  const selectedAthlete = filteredAthletes.length === 1
    ? athleteId(filteredAthletes[0])
    : routeAthlete ? athleteId(routeAthlete) : '';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl(athleteSlug(selectedAthlete)));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        window.prompt('Copie o link:', shareUrl(athleteSlug(selectedAthlete)));
      } catch {
        // No clipboard and no prompt (embedded browsers): nothing else to do.
      }
    }
  };

  const groupedAthletes = filteredAthletes.reduce((acc, a) => {
    (acc[a.escalao] ||= []).push(a);
    return acc;
  }, {});
  const sortedCategories = Object.keys(groupedAthletes).sort(compareEscalao);
  const prevSeasonLabel = data.prev_season ? formatSeason(data.prev_season) : null;
  const currentAthlete = selectedAthlete ? data.best_athletes.find(a => athleteId(a) === selectedAthlete) : null;

  const search = (
    <div className="athlete-search">
      <label className="visually-hidden" htmlFor="athlete-search">Pesquisar atleta</label>
      <input
        id="athlete-search"
        type="search"
        className="field"
        placeholder="Nome, escalão ou dorsal"
        value={searchQuery}
        onChange={e => setSearchQuery(e.target.value)}
      />
      <label className="visually-hidden" htmlFor="athlete-select">Atleta</label>
      <select
        id="athlete-select"
        className="field"
        value={selectedAthlete}
        onChange={e => onSelectAthlete(athleteSlug(e.target.value))}
      >
        <option value="" disabled>
          {filteredAthletes.length ? `Escolher atleta (${filteredAthletes.length})` : 'Nenhum atleta encontrado'}
        </option>
        {sortedCategories.map(cat => (
          <optgroup key={cat} label={cat}>
            {groupedAthletes[cat].map(a => (
              <option key={athleteId(a)} value={athleteId(a)}>{formatAthleteWithDorsal(a)}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {currentAthlete && (
        <button type="button" className="btn" onClick={copyLink} aria-live="polite">
          {copied ? <><Check size={16} /> Link copiado</> : <><Link2 size={16} /> Copiar link</>}
        </button>
      )}
    </div>
  );

  if (!currentAthlete) {
    return (
      <>
        {search}
        <div className="empty-state">
          <img className="empty-logo" src={logo} alt="" />
          <div>
            <h2>Escolha um atleta</h2>
            <p>
              Pesquise pelo nome, escalão ou dorsal e escolha na lista para ver os pontos, os lugares em cada etapa e a comparação com a época anterior.
            </p>
          </div>
        </div>
      </>
    );
  }

  const history = data.races
    .map(race => ({ race, result: race.simecq_results.find(a => athleteId(a) === selectedAthlete) }))
    .filter(({ result }) => result);
  const evolutionData = history.map(({ race, result }, i) => ({
    raceId: race.id,
    raceName: shortRace(race.id),
    posicao: result.posicao,
    pontos: result.pontos,
    tempo: result.tempo,
    prevSeason: result.prev_season,
    acumulado: history.slice(0, i + 1).reduce((sum, h) => sum + h.result.pontos, 0),
  }));

  const best = evolutionData.reduce((acc, h) => (!acc || h.posicao < acc.posicao ? h : acc), null);
  const participationRate = Math.round((evolutionData.length / data.races.length) * 100);
  const esc = shortenEscalaoLabel(currentAthlete.escalao);
  const rank = currentAthlete.posicao_escalao;
  const rankNote = rank === 1
    ? `Lidera o ${esc}`
    : rank === 9999
      ? 'Ainda sem lugar na classificação geral'
      : currentAthlete.pontos_falta_proximo > 0
        ? (() => {
          const n = Math.round(currentAthlete.pontos_falta_proximo);
          return `No ${esc}. ${n === 1 ? 'Falta 1 ponto' : `Faltam ${formatNumber(n)} pontos`} para subir um lugar`;
        })()
        : `No ${esc}`;

  return (
    <>
      {search}

      <section className="athlete-overview" aria-labelledby="athlete-name">
        <div className="bib">
          <span className="bib-pin tl" aria-hidden="true" />
          <span className="bib-pin tr" aria-hidden="true" />
          <span className="bib-pin bl" aria-hidden="true" />
          <span className="bib-pin br" aria-hidden="true" />
          <div className="bib-band"><span>SIMECQ</span><span>Troféu CM Oeiras {formatSeason(data.season)}</span></div>
          <div className="bib-number" aria-label={`Dorsal ${currentAthlete.dorsal || 'desconhecido'}`}>{currentAthlete.dorsal || '—'}</div>
          <h2 id="athlete-name" className="bib-name">{currentAthlete.nome}</h2>
          <div className="bib-esc">{currentAthlete.escalao}</div>
        </div>

        <dl className="facts">
          <div className="fact">
            <dt className="fact-label">Pontos na época</dt>
            <dd className="fact-value">{formatNumber(Math.round(currentAthlete.pontos))}</dd>
          </div>
          <div className="fact">
            <dt className="fact-label">Lugar no escalão</dt>
            <dd className="fact-value">{rank === 9999 ? '—' : ordinal(rank)}</dd>
            <dd className="fact-note">{rankNote}</dd>
          </div>
          <div className="fact">
            <dt className="fact-label">Melhor lugar numa etapa</dt>
            <dd className="fact-value">{best ? ordinal(best.posicao) : '—'}</dd>
            {best && <dd className="fact-note">{formatRaceLabel(best.raceId)}</dd>}
          </div>
          <div className="fact">
            <dt className="fact-label">Etapas corridas</dt>
            <dd className="fact-value">{evolutionData.length} de {data.races.length}</dd>
            <dd className="fact-note">{participationRate}% das etapas da época</dd>
          </div>
        </dl>
      </section>

      {prevSeasonLabel && (
        <section className="section" aria-labelledby="prev-title">
          <div className="section-head">
            <h3 id="prev-title" className="section-title">Comparação com a época anterior</h3>
          </div>
          <PrevSeason summary={currentAthlete.prev_season_summary} athlete={currentAthlete} />
        </section>
      )}

      <section className="section" aria-labelledby="evolution-title">
        <div className="section-head">
          <h3 id="evolution-title" className="section-title">Lugar e pontos em cada etapa</h3>
          <div className="legend">
            <span className="legend-item"><span className="legend-swatch" style={{ background: 'var(--club)' }} />Lugar no escalão</span>
            <span className="legend-item"><span className="legend-swatch" style={{ background: 'var(--ink)' }} />Pontos</span>
          </div>
        </div>
        <div className="panel">
          <div className="chart-box" style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={evolutionData} margin={{ top: 12, right: 8, bottom: 4, left: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="raceName" stroke="var(--rule)" tick={axisTick} />
                <YAxis yAxisId="left" reversed domain={[1, 'auto']} stroke="var(--rule)" tick={axisTick} allowDecimals={false} width={36} tickFormatter={(v) => `${v}.º`} />
                <YAxis yAxisId="right" orientation="right" stroke="var(--rule)" tick={axisTick} allowDecimals={false} width={32} />
                <Tooltip
                  contentStyle={tooltipTheme}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={(value, name) => (name === 'Lugar' ? [ordinal(value), 'Lugar'] : [value, 'Pontos'])}
                />
                <Line yAxisId="left" type="monotone" dataKey="posicao" name="Lugar" stroke="var(--club)" strokeWidth={3}
                  dot={{ r: 5, fill: 'var(--club)', strokeWidth: 2, stroke: 'var(--panel)' }} activeDot={{ r: 7 }} />
                <Line yAxisId="right" type="monotone" dataKey="pontos" name="Pontos" stroke="var(--ink)" strokeWidth={2} strokeDasharray="5 4"
                  dot={{ r: 4, fill: 'var(--ink)', strokeWidth: 2, stroke: 'var(--panel)' }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="history-title">
        <div className="section-head">
          <h3 id="history-title" className="section-title">Etapas</h3>
        </div>
        <TableScroll>
          <table>
            <thead>
              <tr>
                <th>Etapa</th>
                <th>Lugar</th>
                <th>Tempo</th>
                <th className="num">Pontos</th>
                <th className="num">Acumulado</th>
                {prevSeasonLabel && <th title="Lugar no escalão vs mesmo GP na época anterior">Δ lugar</th>}
                {prevSeasonLabel && <th title="Tempo vs mesmo GP na época anterior">Δ tempo</th>}
              </tr>
            </thead>
            <tbody>
              {evolutionData.map((h) => (
                <tr key={h.raceId}>
                  <td>{formatRaceLabel(h.raceId)}</td>
                  <td><Position value={h.posicao} /></td>
                  <td>{h.tempo || '—'}</td>
                  <td className="num">{h.pontos}</td>
                  <td className="num">{h.acumulado}</td>
                  {prevSeasonLabel && <td><DeltaPos prev={h.prevSeason} /></td>}
                  {prevSeasonLabel && <td><DeltaTime prev={h.prevSeason} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </section>
    </>
  );
}
