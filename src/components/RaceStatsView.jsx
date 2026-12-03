import { useState } from 'react';
import { Activity, Trophy, TrendingUp, Users, History } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { formatSeason, athleteId, formatRaceLabel, formatEventDate, shortenEscalaoLabel, formatAthleteWithDorsal, parseRaceTime, compareEscalao } from '../lib/format';
import { tooltipTheme, tooltipLabelStyle, tooltipItemStyle } from '../lib/chartTheme';
import { useIsMobile } from '../lib/useIsMobile';
import { DeltaPos, DeltaTime, KpiVsPrev } from './Delta';
import { TableScroll } from './TableScroll';
import { renderMedal } from './Medal';

export function RaceStatsView({ data, raceData, previousRaceData, selectedRaceId, setSelectedRaceId }) {
  const [subTab, setSubTab] = useState('global');
  const [classificationView, setClassificationView] = useState('general');
  const [sortField, setSortField] = useState('pontos');
  const [sortAsc, setSortAsc] = useState(false);
  const [improverSortField, setImproverSortField] = useState('improvedBy');
  const [improverSortAsc, setImproverSortAsc] = useState(false);
  const [vsPrevSortField, setVsPrevSortField] = useState('delta_posicao');
  const [vsPrevSortAsc, setVsPrevSortAsc] = useState(false);
  const isMobile = useIsMobile();
  const yAxisWidth = isMobile ? 125 : 180;

  const colPos = { width: '12%' };
  const colName = { width: '43%' };
  const colEsc = { width: '20%' };
  const colTime = { width: '12.5%' };
  const colPts = { width: '12.5%' };

  const provasSet = new Set(raceData.simecq_results.map(a => a.prova || "Desconhecida"));
  const provasArray = Array.from(provasSet).sort((a, b) => {
    const matchA = a.match(/\d+/);
    const matchB = b.match(/\d+/);
    if (matchA && matchB) return parseInt(matchA[0]) - parseInt(matchB[0]);
    return a.localeCompare(b);
  });

  const totalPoints = raceData.simecq_results.reduce((acc, curr) => acc + curr.pontos, 0);
  const partCount = raceData.simecq_results.length;

  // `simecq` flag is set by update_data.py (is_simecq)
  const sRankThisRaceObj = raceData.club_rankings.find(c => c.simecq);
  const sRankThisRace = sRankThisRaceObj ? sRankThisRaceObj.posicao : 'N/A';

  const overallClubObj = data.overall_club_rankings.find(c => c.simecq);
  const sGlobalRank = overallClubObj ? overallClubObj.posicao : 'N/A';

  // Club in the same GP last season (club_prev_season is attached by update_data.py)
  const clubPrev = raceData.club_prev_season;
  const clubPrevTitle = clubPrev && data.prev_season
    ? `Mesmo GP em ${formatSeason(data.prev_season)} (${formatEventDate(clubPrev.event_date)})`
    : undefined;

  const isFemaleEscalao = (esc) => /\bF\b|feminino/i.test(esc);
  const femalePoints = raceData.simecq_results.filter(a => isFemaleEscalao(a.escalao)).reduce((s, a) => s + a.pontos, 0);
  const femalePct = totalPoints > 0 ? Math.round((femalePoints / totalPoints) * 100) : 0;
  const malePct = 100 - femalePct;

  const improvers = [];
  const newAthletes = [];
  if (previousRaceData) {
    raceData.simecq_results.forEach(a => {
      let lastResultPos = null;
      for (let i = data.races.findIndex(r => r.id === selectedRaceId) - 1; i >= 0; i--) {
        const pastResult = data.races[i].simecq_results.find(pa => athleteId(pa) === athleteId(a));
        if (pastResult) { lastResultPos = pastResult.posicao; break; }
      }
      if (!lastResultPos) newAthletes.push(a);
      else if (a.posicao < lastResultPos) improvers.push({ athlete: a, improvedBy: lastResultPos - a.posicao });
    });
  }

  const escalaoPoints = {};
  raceData.simecq_results.forEach(a => {
    escalaoPoints[a.escalao] = (escalaoPoints[a.escalao] || 0) + a.pontos;
  });
  const barData = Object.keys(escalaoPoints)
    .map(k => ({ name: k, value: Math.round(escalaoPoints[k] * 10) / 10 }))
    .sort((a, b) => b.value - a.value);

  // Same GP, previous season (prev_season is attached by update_data.py)
  const prevSeasonLabel = data.prev_season ? formatSeason(data.prev_season) : null;
  const vsPrev = raceData.simecq_results.filter(a => a.prev_season);
  const vsPrevBetter = vsPrev.filter(a => a.prev_season.delta_posicao > 0).length;
  const vsPrevWorse = vsPrev.filter(a => a.prev_season.delta_posicao < 0).length;
  const vsPrevSame = vsPrev.length - vsPrevBetter - vsPrevWorse;
  const vsPrevTimed = vsPrev.filter(a => a.prev_season.delta_tempo_s !== null && a.prev_season.delta_tempo_s !== undefined);
  const vsPrevFaster = vsPrevTimed.filter(a => a.prev_season.delta_tempo_s < 0).length;
  const showVsPrev = Boolean(prevSeasonLabel) && vsPrev.length > 0;
  const kpiSpan = showVsPrev ? 'span 3' : 'span 4';

  const SPECIAL_TABS = ['global', 'improvers', 'new', 'vsPrev'];
  const availableTabs = new Set(['global', ...provasArray]);
  if (improvers.length > 0) availableTabs.add('improvers');
  if (newAthletes.length > 0) availableTabs.add('new');
  if (showVsPrev) availableTabs.add('vsPrev');

  const activeSubTab = availableTabs.has(subTab) ? subTab : 'global';
  const isProvaTab = !SPECIAL_TABS.includes(activeSubTab);

  let displayAthletes = raceData.simecq_results;
  if (isProvaTab) {
    displayAthletes = raceData.simecq_results.filter(a => (a.prova || "Desconhecida") === activeSubTab);
  }

  const groupedByEscalao = displayAthletes.reduce((groups, athlete) => {
    if (!groups[athlete.escalao]) groups[athlete.escalao] = [];
    groups[athlete.escalao].push(athlete);
    return groups;
  }, {});

  const sortedAthletes = [...displayAthletes].sort((a, b) => {
    let valA = a[sortField];
    let valB = b[sortField];

    if (sortField === 'tempo') {
      valA = parseRaceTime(valA);
      valB = parseRaceTime(valB);
    }

    if (valA < valB) return sortAsc ? -1 : 1;
    if (valA > valB) return sortAsc ? 1 : -1;
    return a.posicao - b.posicao;
  });

  const handleSort = (field) => {
    setSortAsc((currentDirection) => (sortField === field ? !currentDirection : field === 'tempo'));
    setSortField(field);
  };

  const sortArrow = (field) => {
    if (sortField !== field) return ' ↕';
    return sortAsc ? ' ↑' : ' ↓';
  };

  const handleImproverSort = (field) => {
    setImproverSortAsc((cur) => (improverSortField === field ? !cur : field !== 'improvedBy'));
    setImproverSortField(field);
  };

  const sortedImprovers = [...improvers].sort((a, b) => {
    if (improverSortField === 'improvedBy') {
      return improverSortAsc ? a.improvedBy - b.improvedBy : b.improvedBy - a.improvedBy;
    }
    if (improverSortField === 'escalao') {
      const cmp = improverSortAsc
        ? compareEscalao(a.athlete.escalao, b.athlete.escalao)
        : compareEscalao(b.athlete.escalao, a.athlete.escalao);
      return cmp !== 0 ? cmp : b.improvedBy - a.improvedBy;
    }
    return 0;
  });

  const improverSortArrow = (field) => {
    if (improverSortField !== field) return ' ↕';
    return improverSortAsc ? ' ↑' : ' ↓';
  };

  const handleVsPrevSort = (field) => {
    // default: best first (biggest position gain / biggest time drop)
    setVsPrevSortAsc((cur) => (vsPrevSortField === field ? !cur : field !== 'delta_posicao'));
    setVsPrevSortField(field);
  };

  const vsPrevSortArrow = (field) => {
    if (vsPrevSortField !== field) return ' ↕';
    return vsPrevSortAsc ? ' ↑' : ' ↓';
  };

  const sortedVsPrev = [...vsPrev].sort((a, b) => {
    let cmp;
    if (vsPrevSortField === 'escalao') {
      cmp = compareEscalao(a.escalao, b.escalao);
    } else if (vsPrevSortField === 'delta_tempo_s') {
      // athletes without a comparable time always go last
      const ta = a.prev_season.delta_tempo_s ?? null;
      const tb = b.prev_season.delta_tempo_s ?? null;
      if (ta === null || tb === null) return (ta === null) - (tb === null);
      cmp = ta - tb;
    } else {
      cmp = a.prev_season.delta_posicao - b.prev_season.delta_posicao;
    }
    return vsPrevSortAsc ? cmp : -cmp;
  });

  return (
    <>
      <div className="flex-center">
        <select className="modern-select" value={selectedRaceId} onChange={e => setSelectedRaceId(e.target.value)}>
          {data.races.map(r => <option key={r.id} value={r.id}>{`${formatRaceLabel(r.id)} • ${formatEventDate(r.event_date)}`}</option>)}
        </select>
      </div>
      <div className="event-meta">
        <span className="event-title">{formatRaceLabel(raceData.id)}</span>
        <span className="event-date">{formatEventDate(raceData.event_date)}</span>
      </div>

      <div className="bento-grid">
        <div className="bento-item" style={{ gridColumn: kpiSpan }}>
          <div className="item-title"><Activity size={16} /> Pontuação Etapa</div>
          <div className="kpi-value">{Math.round(totalPoints)}</div>
          <div className="kpi-subtext">Pontos combinados</div>
          {clubPrev && <KpiVsPrev delta={clubPrev.delta_pontos} unit="pts" prevText={`${Math.round(clubPrev.pontos)} pts`} title={clubPrevTitle} />}
        </div>
        <div className="bento-item" style={{ gridColumn: kpiSpan }}>
          <div className="item-title"><Users size={16} /> Atletas</div>
          <div className="kpi-value">{partCount}</div>
          <div className="kpi-subtext">Total em competição</div>
          {clubPrev && <KpiVsPrev delta={clubPrev.delta_atletas} prevText={`${clubPrev.atletas} atletas`} title={clubPrevTitle} />}
        </div>
        <div className="bento-item" style={{ gridColumn: kpiSpan }}>
          <div className="item-title"><Trophy size={16} /> Rank Clube</div>
          <div className="kpi-value">#{sRankThisRace}</div>
          <div className="kpi-subtext">Geral: #{sGlobalRank}</div>
          {clubPrev && <KpiVsPrev delta={clubPrev.delta_posicao} unit={Math.abs(clubPrev.delta_posicao) === 1 ? 'lugar' : 'lugares'} prevText={`#${clubPrev.posicao} de ${clubPrev.clubes}`} title={clubPrevTitle} />}
        </div>
        {showVsPrev && (
          <div className="bento-item" style={{ gridColumn: kpiSpan }}>
            <div className="item-title"><History size={16} /> Vs época anterior</div>
            <div className="vs-card-stats">
              <div>
                <span className="vs-card-value delta-up">{vsPrevBetter}</span>
                <span className="vs-card-label">subiram</span>
              </div>
              <div>
                <span className="vs-card-value delta-down">{vsPrevWorse}</span>
                <span className="vs-card-label">desceram</span>
              </div>
              {vsPrevSame > 0 && (
                <div>
                  <span className="vs-card-value delta-eq">{vsPrevSame}</span>
                  <span className="vs-card-label">{vsPrevSame === 1 ? 'igual' : 'iguais'}</span>
                </div>
              )}
            </div>
            <div className="kpi-subtext">
              Posição no escalão · {vsPrev.length} atletas com resultado nos dois anos
            </div>
            {vsPrevTimed.length > 0 && (
              <div className="vs-card-time">
                Mais rápidos: <strong className="delta-up">{vsPrevFaster}</strong> de {vsPrevTimed.length}
                <span className="kpi-subtext"> (com tempo comparável)</span>
              </div>
            )}
          </div>
        )}

        <div className="bento-item" style={{ gridColumn: 'span 12' }}>
          <div className="item-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}><TrendingUp size={16} /> Distribuição de Pontos</span>
            <span style={{ fontWeight: 'normal', color: 'var(--muted)', fontSize: '0.9rem' }}>
              (<span style={{ color: '#fb7185' }}>{femalePct}%</span> <span style={{ color: '#3b82f6' }}>{malePct}%</span>)
            </span>
          </div>
          <div style={{ width: '100%', height: `${Math.max(340, barData.length * 32 + 60)}px`, marginTop: '1rem', minWidth: 0 }}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={barData} layout="vertical" margin={{ top: 8, right: 18, bottom: 8, left: isMobile ? 4 : 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis type="number" stroke="var(--muted)" tick={{ fontSize: 10 }} />
                <YAxis dataKey="name" type="category" width={yAxisWidth} stroke="var(--muted)" tick={{ fontSize: 10 }} tickFormatter={shortenEscalaoLabel} />
                <Tooltip
                  contentStyle={tooltipTheme}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={(value) => [value, 'Pontos']}
                  labelFormatter={shortenEscalaoLabel}
                />
                <Bar dataKey="value" barSize={20} radius={[0, 6, 6, 0]}>
                  {barData.map((e, index) => {
                    const name = e.name.toUpperCase();
                    const isFemale = /\bF\b/.test(name) || name.includes('FEMININO');
                    return (
                      <Cell
                        key={index}
                        fill={isFemale ? '#fb7185' : '#3b82f6'}
                        fillOpacity={0.8}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bento-item" style={{ gridColumn: 'span 12' }}>
          <div className="sub-tabs">
            <button className={`sub-tab-btn ${activeSubTab === 'global' ? 'active' : ''}`} onClick={() => setSubTab('global')}>Resumo</button>
            {provasArray.map(p => <button key={p} className={`sub-tab-btn ${activeSubTab === p ? 'active' : ''}`} onClick={() => setSubTab(p)}>{p}</button>)}
            {improvers.length > 0 && <button className={`sub-tab-btn ${activeSubTab === 'improvers' ? 'active' : ''}`} onClick={() => setSubTab('improvers')}>Subidas</button>}
            {newAthletes.length > 0 && <button className={`sub-tab-btn ${activeSubTab === 'new' ? 'active' : ''}`} onClick={() => setSubTab('new')}>Estreias</button>}
            {showVsPrev && <button className={`sub-tab-btn ${activeSubTab === 'vsPrev' ? 'active' : ''}`} onClick={() => setSubTab('vsPrev')} title={`Mesmo GP em ${prevSeasonLabel}`}>Vs época anterior</button>}
          </div>

          {isProvaTab && (
            <div className="view-toggle-row">
              <div className="view-toggle">
                <button
                  className={`view-toggle-btn ${classificationView === 'general' ? 'active' : ''}`}
                  onClick={() => setClassificationView('general')}
                >
                  Geral
                </button>
                <button
                  className={`view-toggle-btn ${classificationView === 'byEscalao' ? 'active' : ''}`}
                  onClick={() => setClassificationView('byEscalao')}
                >
                  Por Escalão
                </button>
              </div>
            </div>
          )}

          <TableScroll className={isProvaTab ? 'table-wrapper-separated' : ''}>
            {activeSubTab === 'vsPrev' ? (
              <table>
                <thead>
                  <tr>
                    <th>Atleta</th>
                    <th className="sortable-header" onClick={() => handleVsPrevSort('escalao')}>Escalão{vsPrevSortArrow('escalao')}</th>
                    <th title={`${prevSeasonLabel} → ${formatSeason(data.season)}`}>Pos anterior → atual</th>
                    <th className="sortable-header" onClick={() => handleVsPrevSort('delta_posicao')}>Δ Pos{vsPrevSortArrow('delta_posicao')}</th>
                    <th>Tempo</th>
                    <th className="sortable-header" onClick={() => handleVsPrevSort('delta_tempo_s')}>Δ Tempo{vsPrevSortArrow('delta_tempo_s')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedVsPrev.map((a) => (
                    <tr key={athleteId(a)}>
                      <td>{formatAthleteWithDorsal(a)}</td>
                      <td>
                        {shortenEscalaoLabel(a.escalao)}
                        {a.prev_season.mudou_escalao && <span className="delta-note"> (era {shortenEscalaoLabel(a.prev_season.escalao)})</span>}
                      </td>
                      <td>{a.prev_season.posicao}º → {a.posicao}º</td>
                      <td><DeltaPos prev={a.prev_season} /></td>
                      <td>{a.tempo || '-'}</td>
                      <td><DeltaTime prev={a.prev_season} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : activeSubTab === 'improvers' ? (
              <table>
                <thead>
                  <tr>
                    <th style={colName}>Atleta</th>
                    <th
                      className="sortable-header"
                      style={colEsc}
                      onClick={() => handleImproverSort('escalao')}
                    >
                      Escalão{improverSortArrow('escalao')}
                    </th>
                    <th
                      className="sortable-header"
                      style={colPts}
                      onClick={() => handleImproverSort('improvedBy')}
                    >
                      Evolução{improverSortArrow('improvedBy')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedImprovers.map((imp, i) => (
                    <tr key={i}>
                      <td>{formatAthleteWithDorsal(imp.athlete)}</td>
                      <td>{shortenEscalaoLabel(imp.athlete.escalao)}</td>
                      <td className="text-success">↑ {imp.improvedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : activeSubTab === 'new' ? (
              <table>
                <thead><tr><th style={colName}>Atleta</th><th style={colEsc}>Escalão</th><th style={colPts}>Status</th></tr></thead>
                <tbody>{newAthletes.map((na, i) => <tr key={i}><td>{formatAthleteWithDorsal(na)}</td><td>{shortenEscalaoLabel(na.escalao)}</td><td className="text-secondary">Estreia</td></tr>)}</tbody> 
              </table>
            ) : activeSubTab !== 'global' && classificationView === 'byEscalao' ? (
              <div className="classification-stack">
                {Object.keys(groupedByEscalao).sort(compareEscalao).map((escalao) => (
                  <div key={escalao} className="escalao-section">
                    <div className="escalao-heading">{escalao}</div>
                    <TableScroll className="table-wrapper-nested">
                      <table>
                        <thead>
                          <tr>
                            <th style={colPos}>Pos</th>
                            <th style={colName}>Atleta</th>
                            <th style={colTime}>Tempo</th>
                            <th style={colPts}>Pts</th>
                            {showVsPrev && <th style={colPts}>Δ Pos</th>}
                            {showVsPrev && <th style={colTime}>Δ Tempo</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {[...groupedByEscalao[escalao]]
                            .sort((a, b) => a.posicao - b.posicao)
                            .map((athlete, index) => (
                              <tr key={`${athlete.dorsal}-${index}`}>
                                <td>{renderMedal(athlete.posicao)}</td>
                                <td>{formatAthleteWithDorsal(athlete)}</td>
                                <td>{athlete.tempo || '-'}</td>
                                <td>{athlete.pontos}</td>
                                {showVsPrev && <td><DeltaPos prev={athlete.prev_season} /></td>}
                                {showVsPrev && <td><DeltaTime prev={athlete.prev_season} /></td>}
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </TableScroll>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th style={colPos}>Pos</th><th style={colName}>Atleta</th><th style={colEsc}>Escalão</th>
                      {activeSubTab !== 'global' && <th className="sortable-header" style={colTime} onClick={() => handleSort('tempo')}>Tempo{sortArrow('tempo')}</th>}
                      <th className="sortable-header" style={colPts} onClick={() => handleSort('pontos')}>Pts{sortArrow('pontos')}</th>
                      {showVsPrev && !isProvaTab && <th style={colPts} title={`Posição vs mesmo GP em ${prevSeasonLabel}`}>Vs época anterior</th>}
                      {showVsPrev && isProvaTab && <th style={{ ...colPts, whiteSpace: 'nowrap' }} title={`Posição vs mesmo GP em ${prevSeasonLabel}`}>Δ Pos</th>}
                      {showVsPrev && isProvaTab && <th style={{ ...colTime, whiteSpace: 'nowrap' }} title={`Tempo vs mesmo GP em ${prevSeasonLabel}`}>Δ Tempo</th>}
                    </tr>
                  </thead>
                  <tbody>{sortedAthletes.map((a, i) => <tr key={i}><td>{renderMedal(a.posicao)}</td><td>{formatAthleteWithDorsal(a)}</td><td>{shortenEscalaoLabel(a.escalao)}</td>{activeSubTab !== 'global' && <td>{a.tempo || '-'}</td>}<td>{a.pontos}</td>{showVsPrev && <td><DeltaPos prev={a.prev_season} /></td>}{showVsPrev && isProvaTab && <td><DeltaTime prev={a.prev_season} /></td>}</tr>)}</tbody>
                </table>
              </>
            )}
          </TableScroll>
        </div>
      </div>
    </>
  );
}
