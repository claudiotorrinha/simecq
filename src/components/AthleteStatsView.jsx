import { useState } from 'react';
import { Activity, Trophy, TrendingUp, Users, Star, User, History, LineChart as LineIcon, Link2, Check } from 'lucide-react';
import { athleteSlug } from '../lib/route';
import { ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from 'recharts';
import { formatSeason, athleteId, formatRaceLabel, formatDeltaSeconds, shortenEscalaoLabel, formatAthleteWithDorsal, compareEscalao } from '../lib/format';
import { tooltipTheme, tooltipLabelStyle, tooltipItemStyle } from '../lib/chartTheme';
import { useIsMobile } from '../lib/useIsMobile';
import { DeltaPos, DeltaTime } from './Delta';
import { TableScroll } from './TableScroll';
import { renderMedal } from './Medal';

// `athleteSlug` (from the URL) and `onSelectAthlete` come from App's hash routing.
export function AthleteStatsView({ data, theme, athleteSlug: routeSlug, onSelectAthlete, shareUrl }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const isMobile = useIsMobile();

  const pointsColor = theme === 'dark' ? 'white' : 'black';

  const athletes = [...data.best_athletes].sort((a, b) => a.nome.localeCompare(b.nome));

  const filteredAthletes = athletes.filter(a =>
    a.nome.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.escalao.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.dorsal?.toString().includes(searchQuery.trim())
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
    if (!acc[a.escalao]) acc[a.escalao] = [];
    acc[a.escalao].push(a);
    return acc;
  }, {});

  const sortedCategories = Object.keys(groupedAthletes).sort(compareEscalao);
  const prevSeasonLabel = data.prev_season ? formatSeason(data.prev_season) : null;

  return (
    <div className="bento-grid">
      <div className="bento-item" style={{ gridColumn: 'span 12' }}>
        <div className="flex-center" style={{ marginBottom: '1rem', flexDirection: isMobile ? 'column' : 'row', gap: '1rem' }}>
          <div className="search-container" style={{ width: '100%', maxWidth: '300px' }}>
            <input
              type="text"
              className="modern-input"
              placeholder="Pesquisar atleta..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>
          <select
            className="modern-select"
            value={selectedAthlete}
            onChange={e => onSelectAthlete(athleteSlug(e.target.value))}
            style={{ width: '100%', maxWidth: '400px', marginBottom: 0 }}
          >
            <option value="" disabled>Selecione um atleta...</option>
            {sortedCategories.map(cat => (
              <optgroup key={cat} label={cat}>
                {groupedAthletes[cat].map(a => (
                  <option key={athleteId(a)} value={athleteId(a)}>
                    {formatAthleteWithDorsal(a)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {selectedAthlete && (
            <button className="theme-toggle share-link-btn" onClick={copyLink}>
              {copied ? <><Check size={14} /> Link copiado</> : <><Link2 size={14} /> Copiar link</>}
            </button>
          )}
        </div>
      </div>

      {!selectedAthlete ? (
        <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 12', textAlign: 'center', padding: '4rem 2rem' }}>
          <div className="flex-center" style={{ flexDirection: 'column', gap: '1rem' }}>
            <div style={{ background: 'var(--surface-strong)', padding: '1.5rem', borderRadius: '50%', border: '1px solid var(--card-border)' }}>
              <User size={48} strokeWidth={1.5} color="var(--muted)" />
            </div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--foreground)' }}>Nenhum atleta selecionado</h3>
            <p style={{ margin: 0, color: 'var(--muted)', maxWidth: '400px', lineHeight: 1.5 }}>
              Pesquise pelo nome ou escalão e selecione um atleta para visualizar as suas estatísticas, evolução e histórico de provas.
            </p>
          </div>
        </div>
      ) : (() => {
        const currentAthlete = data.best_athletes.find(a => athleteId(a) === selectedAthlete);
        if (!currentAthlete) return null;
        const prevSummary = currentAthlete.prev_season_summary;

        // Extract history
        const history = data.races.map(race => {
          const result = race.simecq_results.find(a => athleteId(a) === selectedAthlete);
          return {
            raceId: race.id,
            raceName: formatRaceLabel(race.id),
            posicao: result ? result.posicao : null,
            pontos: result ? result.pontos : 0,
            tempo: result ? result.tempo : null,
            prevSeason: result ? result.prev_season : null,
            participou: !!result
          };
        });

        // Filter only races where they participated for the charts
        const participatedHistory = history.filter(h => h.participou);

        // Cumulative points
        let runningTotal = 0;
        const evolutionData = participatedHistory.map(h => {
          runningTotal += h.pontos;
          return {
            ...h,
            acumulado: runningTotal
          };
        });

        const bestPos = Math.min(...participatedHistory.map(h => h.posicao));
        const participationRate = Math.round((participatedHistory.length / data.races.length) * 100);

        return (
          <>
            <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 3' }}>
              <div className="item-title"><Activity size={16} /> Pontos Totais</div>
              <div className="kpi-value">{Math.round(currentAthlete.pontos)}</div>
              <div className="kpi-subtext">Acumulado da época</div>
            </div>

            <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 3' }}>
              <div className="item-title"><Trophy size={16} /> Rank Escalão</div>
              <div className="kpi-value">
                {currentAthlete.posicao_escalao === 1 ? (
                  <span className="flex-align" style={{ gap: '8px', color: '#fbbf24' }}><Trophy size={28} fill="currentColor" stroke="none" /> 1º</span>
                ) : currentAthlete.posicao_escalao === 9999 ? (
                  "N/A"
                ) : (
                  `#${currentAthlete.posicao_escalao}`
                )}
              </div>
              <div className="kpi-subtext">
                {currentAthlete.posicao_escalao === 1
                  ? `Líder no ${shortenEscalaoLabel(currentAthlete.escalao)}`
                  : currentAthlete.posicao_escalao === 9999
                    ? "Sem classificação geral"
                    : `+${Math.round(currentAthlete.pontos_falta_proximo || 0)} pts p/ subir • Geral no ${shortenEscalaoLabel(currentAthlete.escalao)}`}
              </div>
            </div>

            <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 3' }}>
              <div className="item-title"><Star size={16} /> Melhor Posição</div>
              <div className="kpi-value">{bestPos}º</div>
              <div className="kpi-subtext">Recorde pessoal em prova</div>
            </div>

            <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 3' }}>
              <div className="item-title"><Users size={16} /> Participação</div>
              <div className="kpi-value">{participationRate}%</div>
              <div className="kpi-subtext">{participatedHistory.length} de {data.races.length} provas</div>
            </div>

            {prevSeasonLabel && (
              <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 12' }}>
                <div className="item-title"><TrendingUp size={16} /> Evolução vs época anterior</div>
                {!prevSummary ? (
                  <div className="kpi-subtext">Sem registo deste atleta no Troféu na época anterior.</div>
                ) : (
                  <div className="prev-season-grid">
                    <div>
                      <span className="simecq-stat-label">Final da época anterior</span>
                      <span className="prev-season-value">
                        {prevSummary.posicao_escalao ? `#${prevSummary.posicao_escalao}` : 'N/A'}
                      </span>
                      <span className="kpi-subtext">
                        {prevSummary.escalao ? `${shortenEscalaoLabel(prevSummary.escalao)} • ${Math.round(prevSummary.pontos)} pts • ` : ''}
                        {prevSummary.participacoes} provas
                      </span>
                    </div>
                    <div>
                      <span className="simecq-stat-label">Mesmo GP, posição</span>
                      {(() => {
                        // Average places gained (+) / lost (−) vs the same GPs last season
                        const n = prevSummary.gps_comparaveis;
                        const avg = prevSummary.media_delta_posicao;
                        if (!n || avg === null) {
                          return (
                            <>
                              <span className="prev-season-value">—</span>
                              <span className="kpi-subtext">Ainda sem GPs repetidos esta época</span>
                            </>
                          );
                        }
                        const avgText = String(Math.round(Math.abs(avg) * 10) / 10).replace('.', ',');
                        const gpWord = n === 1 ? 'GP' : 'GPs';
                        return (
                          <>
                            <span className="prev-season-value">
                              {avg > 0 ? <span className="delta-up">▲ {avgText}</span>
                                : avg < 0 ? <span className="delta-down">▼ {avgText}</span>
                                  : <span className="delta-eq">= 0</span>}
                            </span>
                            <span className="kpi-subtext">
                              {avg === 0 ? 'Mesma posição' : `${avg > 0 ? 'Lugares ganhos' : 'Lugares perdidos'}${n > 1 ? ' em média' : ''}`}
                              {` · melhor em ${prevSummary.melhorou_posicao} de ${n} ${gpWord}`}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                    <div>
                      <span className="simecq-stat-label">Mesmo GP, tempo</span>
                      <span className="prev-season-value">
                        {prevSummary.media_delta_tempo_s !== null ? (
                          <span className={prevSummary.media_delta_tempo_s < 0 ? 'delta-up' : prevSummary.media_delta_tempo_s > 0 ? 'delta-down' : ''}>
                            {formatDeltaSeconds(prevSummary.media_delta_tempo_s)}
                          </span>
                        ) : '—'}
                      </span>
                      <span className="kpi-subtext">
                        {prevSummary.media_delta_tempo_s !== null
                          ? 'Diferença média (negativo = mais rápido)'
                          : prevSummary.escalao && prevSummary.escalao !== currentAthlete.escalao
                            ? 'Mudou de escalão: distâncias diferentes'
                            : 'Sem tempos comparáveis'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 12' }}>
              <div className="item-title"><LineIcon size={16} /> Evolução de Posicionamento e Pontos</div>
              <div style={{ width: '100%', height: '300px', marginTop: '1rem' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={evolutionData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="raceName" stroke="var(--muted)" tick={{ fontSize: 10 }} />
                    <YAxis
                      yAxisId="left"
                      orientation="left"
                      reversed
                      domain={[1, 'auto']}
                      stroke="var(--success)"
                      tick={{ fontSize: 10 }}
                      allowDecimals={false}
                      label={{ value: 'Posição', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle', fill: 'var(--success)' } }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke={pointsColor}
                      tick={{ fontSize: 10 }}
                      allowDecimals={false}
                      label={{ value: 'Pontos', angle: 90, position: 'insideRight', style: { textAnchor: 'middle', fill: pointsColor } }}
                    />
                    <Tooltip
                      contentStyle={tooltipTheme}
                      itemStyle={tooltipItemStyle}
                      labelStyle={tooltipLabelStyle}
                      formatter={(value, name) => {
                        if (name === 'posicao') return [`${value}º`, 'Posição'];
                        if (name === 'pontos') return [value, 'Pontos'];
                        return [value, name];
                      }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="posicao"
                      stroke="var(--success)"
                      strokeWidth={3}
                      dot={{ r: 6, fill: 'var(--success)', strokeWidth: 2, stroke: 'var(--background)' }}
                      activeDot={{ r: 8 }}
                      name="Posição"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="pontos"
                      stroke={pointsColor}
                      strokeWidth={3}
                      dot={{ r: 6, fill: pointsColor, strokeWidth: 2, stroke: 'var(--background)' }}
                      activeDot={{ r: 8 }}
                      name="Pontos"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bento-item animate-fade-up" style={{ gridColumn: 'span 12' }}>
              <div className="item-title"><History size={16} /> Histórico de Provas</div>
              <TableScroll>
                <table>
                  <thead>
                    <tr>
                      <th>Prova</th>
                      <th>Posição</th>
                      <th>Tempo</th>
                      <th>Pontos</th>
                      <th>Acumulado</th>
                      {prevSeasonLabel && <th>Δ Pos vs época anterior</th>}
                      {prevSeasonLabel && <th>Δ Tempo vs época anterior</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {evolutionData.map((h, i) => (
                      <tr key={i}>
                        <td>{h.raceName}</td>
                        <td>{renderMedal(h.posicao)}</td>
                        <td>{h.tempo || '-'}</td>
                        <td>{h.pontos}</td>
                        <td>{h.acumulado}</td>
                        {prevSeasonLabel && <td><DeltaPos prev={h.prevSeason} /></td>}
                        {prevSeasonLabel && <td><DeltaTime prev={h.prevSeason} /></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </div>
          </>
        );
      })()}
    </div>
  );
}
