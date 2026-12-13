import { useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { formatSeason, athleteId, formatRaceLabel, formatLongDate, formatEventDate, shortenEscalaoLabel, parseRaceTime, compareEscalao, ordinal, formatNumber } from '../lib/format';
import { tooltipTheme, tooltipLabelStyle, tooltipItemStyle, axisTick } from '../lib/chartTheme';
import { useIsMobile } from '../lib/useIsMobile';
import { DeltaPos, DeltaTime, KpiVsPrev } from './Delta';
import { TableScroll } from './TableScroll';
import { Position } from './Medal';
import { SortTh } from './SortTh';
import { AthleteName } from './AthleteName';
import { SeasonStrip } from './SeasonStrip';

const isFemaleEscalao = (esc) => /\bF\b|feminino/i.test(esc);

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

  const results = raceData.simecq_results;
  const provasArray = Array.from(new Set(results.map(a => a.prova || 'Desconhecida'))).sort((a, b) => {
    const matchA = a.match(/\d+/);
    const matchB = b.match(/\d+/);
    if (matchA && matchB) return parseInt(matchA[0]) - parseInt(matchB[0]);
    return a.localeCompare(b);
  });

  const totalPoints = results.reduce((acc, curr) => acc + curr.pontos, 0);
  const partCount = results.length;

  // `simecq` flag is set by update_data.py (is_simecq)
  const clubThisRace = raceData.club_rankings.find(c => c.simecq);
  const clubOverall = data.overall_club_rankings.find(c => c.simecq);

  // Club in the same GP last season (club_prev_season is attached by update_data.py)
  const clubPrev = raceData.club_prev_season;
  const clubPrevTitle = clubPrev && data.prev_season
    ? `Mesmo GP em ${formatSeason(data.prev_season)} (${formatEventDate(clubPrev.event_date)})`
    : undefined;

  const femalePoints = results.filter(a => isFemaleEscalao(a.escalao)).reduce((s, a) => s + a.pontos, 0);
  const femalePct = totalPoints > 0 ? Math.round((femalePoints / totalPoints) * 100) : 0;
  const malePct = 100 - femalePct;

  const improvers = [];
  const newAthletes = [];
  if (previousRaceData) {
    const raceIdx = data.races.findIndex(r => r.id === selectedRaceId);
    results.forEach(a => {
      let lastResultPos = null;
      for (let i = raceIdx - 1; i >= 0; i--) {
        const pastResult = data.races[i].simecq_results.find(pa => athleteId(pa) === athleteId(a));
        if (pastResult) { lastResultPos = pastResult.posicao; break; }
      }
      if (!lastResultPos) newAthletes.push(a);
      else if (a.posicao < lastResultPos) improvers.push({ athlete: a, improvedBy: lastResultPos - a.posicao });
    });
  }

  const escalaoPoints = {};
  results.forEach(a => { escalaoPoints[a.escalao] = (escalaoPoints[a.escalao] || 0) + a.pontos; });
  const barData = Object.keys(escalaoPoints)
    .map(k => ({ name: k, value: Math.round(escalaoPoints[k] * 10) / 10 }))
    .sort((a, b) => b.value - a.value);

  // Same GP, previous season (prev_season is attached by update_data.py)
  const prevSeasonLabel = data.prev_season ? formatSeason(data.prev_season) : null;
  const vsPrev = results.filter(a => a.prev_season);
  const vsPrevBetter = vsPrev.filter(a => a.prev_season.delta_posicao > 0).length;
  const vsPrevWorse = vsPrev.filter(a => a.prev_season.delta_posicao < 0).length;
  const vsPrevSame = vsPrev.length - vsPrevBetter - vsPrevWorse;
  const vsPrevTimed = vsPrev.filter(a => a.prev_season.delta_tempo_s !== null && a.prev_season.delta_tempo_s !== undefined);
  const vsPrevFaster = vsPrevTimed.filter(a => a.prev_season.delta_tempo_s < 0).length;
  const showVsPrev = Boolean(prevSeasonLabel) && vsPrev.length > 0;

  const SPECIAL_TABS = ['global', 'improvers', 'new', 'vsPrev'];
  const availableTabs = new Set(['global', ...provasArray]);
  if (improvers.length > 0) availableTabs.add('improvers');
  if (newAthletes.length > 0) availableTabs.add('new');
  if (showVsPrev) availableTabs.add('vsPrev');

  const activeSubTab = availableTabs.has(subTab) ? subTab : 'global';
  const isProvaTab = !SPECIAL_TABS.includes(activeSubTab);

  const displayAthletes = isProvaTab
    ? results.filter(a => (a.prova || 'Desconhecida') === activeSubTab)
    : results;

  const groupedByEscalao = displayAthletes.reduce((groups, athlete) => {
    (groups[athlete.escalao] ||= []).push(athlete);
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

  const handleImproverSort = (field) => {
    setImproverSortAsc((cur) => (improverSortField === field ? !cur : field !== 'improvedBy'));
    setImproverSortField(field);
  };

  const sortedImprovers = [...improvers].sort((a, b) => {
    if (improverSortField === 'escalao') {
      const cmp = improverSortAsc
        ? compareEscalao(a.athlete.escalao, b.athlete.escalao)
        : compareEscalao(b.athlete.escalao, a.athlete.escalao);
      return cmp !== 0 ? cmp : b.improvedBy - a.improvedBy;
    }
    return improverSortAsc ? a.improvedBy - b.improvedBy : b.improvedBy - a.improvedBy;
  });

  const handleVsPrevSort = (field) => {
    // default: best first (biggest position gain / biggest time drop)
    setVsPrevSortAsc((cur) => (vsPrevSortField === field ? !cur : field !== 'delta_posicao'));
    setVsPrevSortField(field);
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

  const sortProps = { sortField, sortAsc, onSort: handleSort };
  const tabs = [
    { id: 'global', label: 'Resumo' },
    ...provasArray.map(p => ({ id: p, label: p })),
    ...(improvers.length ? [{ id: 'improvers', label: 'Subidas' }] : []),
    ...(newAthletes.length ? [{ id: 'new', label: 'Estreias' }] : []),
    ...(showVsPrev ? [{ id: 'vsPrev', label: 'Vs época anterior', title: `Mesmo GP em ${prevSeasonLabel}` }] : []),
  ];

  return (
    <>
      <SeasonStrip races={data.races} selectedRaceId={selectedRaceId} onSelect={setSelectedRaceId} />

      <section className="race-hero" aria-labelledby="race-title">
        <h2 id="race-title" className="race-title">{formatRaceLabel(raceData.id)}</h2>
        <p className="race-date">{formatLongDate(raceData.event_date)}</p>

        <div className="scoreline">
          <div className="score">
            <div className="score-value">{formatNumber(Math.round(totalPoints))}</div>
            <div className="score-label">pontos</div>
            {clubPrev && <KpiVsPrev delta={clubPrev.delta_pontos} unit="pts" prevText={`${Math.round(clubPrev.pontos)} pts`} title={clubPrevTitle} />}
          </div>
          <div className="score">
            <div className="score-value">{partCount}</div>
            <div className="score-label">{partCount === 1 ? 'atleta' : 'atletas'}</div>
            {clubPrev && <KpiVsPrev delta={clubPrev.delta_atletas} prevText={`${clubPrev.atletas}`} title={clubPrevTitle} />}
          </div>
          <div className="score">
            <div className="score-value">{clubThisRace ? ordinal(clubThisRace.posicao) : '—'}</div>
            <div className="score-label">entre {raceData.club_rankings.length} clubes</div>
            {clubPrev && <KpiVsPrev delta={clubPrev.delta_posicao} unit={Math.abs(clubPrev.delta_posicao) === 1 ? 'lugar' : 'lugares'} prevText={ordinal(clubPrev.posicao)} title={clubPrevTitle} />}
            {clubOverall && <div className="score-note">{ordinal(clubOverall.posicao)} na geral</div>}
          </div>
        </div>

        {showVsPrev && (
          <p className="race-summary">
            {vsPrev.length === 1 ? 'Um atleta correu' : `${vsPrev.length} atletas correram`} este GP nas duas épocas:{' '}
            <strong className="delta-up">{vsPrevBetter}</strong> {vsPrevBetter === 1 ? 'subiu' : 'subiram'} no escalão,{' '}
            <strong className="delta-down">{vsPrevWorse}</strong> {vsPrevWorse === 1 ? 'desceu' : 'desceram'}
            {vsPrevSame > 0 && <>{' '}e <strong>{vsPrevSame}</strong> {vsPrevSame === 1 ? 'ficou igual' : 'ficaram iguais'}</>}.
            {raceData.percurso_alterado
              ? <>{' '}O percurso mudou desde a época anterior, por isso os tempos não são comparados.</>
              : vsPrevTimed.length > 0 && <>{' '}Com tempo comparável, <strong>{vsPrevFaster}</strong> de {vsPrevTimed.length} foram mais rápidos.</>}
          </p>
        )}
      </section>

      <section className="section" aria-labelledby="points-title">
        <div className="section-head">
          <h3 id="points-title" className="section-title">Pontos por escalão</h3>
          <div className="legend">
            <span className="legend-item"><span className="legend-swatch" style={{ background: 'var(--female)' }} />Femininos {femalePct}%</span>
            <span className="legend-item"><span className="legend-swatch" style={{ background: 'var(--male)' }} />Masculinos {malePct}%</span>
          </div>
        </div>
        <div className="panel">
          <div className="chart-box" style={{ height: `${Math.max(300, barData.length * 30 + 50)}px` }}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={barData} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
                <XAxis type="number" stroke="var(--rule)" tick={axisTick} allowDecimals={false} />
                <YAxis dataKey="name" type="category" width={isMobile ? 78 : 88} stroke="var(--rule)" tick={axisTick} tickFormatter={shortenEscalaoLabel} />
                <Tooltip
                  cursor={{ fill: 'var(--panel-2)' }}
                  contentStyle={tooltipTheme}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={(value) => [value, 'Pontos']}
                  labelFormatter={shortenEscalaoLabel}
                />
                <Bar dataKey="value" barSize={18} radius={[0, 3, 3, 0]}>
                  {barData.map((e) => (
                    <Cell key={e.name} fill={isFemaleEscalao(e.name) ? 'var(--female)' : 'var(--male)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="athletes-title">
        <div className="section-head">
          <h3 id="athletes-title" className="section-title">Atletas da SIMECQ</h3>
        </div>
        <div className="subnav" role="tablist" aria-label="Tabelas">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeSubTab === t.id}
              className={`subnav-btn${activeSubTab === t.id ? ' active' : ''}`}
              onClick={() => setSubTab(t.id)}
              title={t.title}
            >
              {t.label}
            </button>
          ))}
        </div>

        {isProvaTab && (
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="Organização da tabela">
              <button type="button" className={`segmented-btn${classificationView === 'general' ? ' active' : ''}`} aria-pressed={classificationView === 'general'} onClick={() => setClassificationView('general')}>Geral</button>
              <button type="button" className={`segmented-btn${classificationView === 'byEscalao' ? ' active' : ''}`} aria-pressed={classificationView === 'byEscalao'} onClick={() => setClassificationView('byEscalao')}>Por escalão</button>
            </div>
          </div>
        )}

        {activeSubTab === 'vsPrev' ? (
          <TableScroll>
            <table>
              <thead>
                <tr>
                  <th>Atleta</th>
                  <SortTh label="Escalão" field="escalao" sortField={vsPrevSortField} sortAsc={vsPrevSortAsc} onSort={handleVsPrevSort} />
                  <th title={`${prevSeasonLabel} → ${formatSeason(data.season)}`}>Lugar antes → agora</th>
                  <SortTh label="Δ lugar" field="delta_posicao" sortField={vsPrevSortField} sortAsc={vsPrevSortAsc} onSort={handleVsPrevSort} />
                  <th>Tempo</th>
                  <SortTh label="Δ tempo" field="delta_tempo_s" sortField={vsPrevSortField} sortAsc={vsPrevSortAsc} onSort={handleVsPrevSort} />
                </tr>
              </thead>
              <tbody>
                {sortedVsPrev.map((a) => (
                  <tr key={athleteId(a)}>
                    <td className="cell-athlete"><AthleteName athlete={a} /></td>
                    <td>
                      {shortenEscalaoLabel(a.escalao)}
                      {a.prev_season.mudou_escalao && <span className="delta-note"> (era {shortenEscalaoLabel(a.prev_season.escalao)})</span>}
                    </td>
                    <td>{ordinal(a.prev_season.posicao)} → {ordinal(a.posicao)}</td>
                    <td><DeltaPos prev={a.prev_season} /></td>
                    <td>{a.tempo || '—'}</td>
                    <td><DeltaTime prev={a.prev_season} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : activeSubTab === 'improvers' ? (
          <TableScroll>
            <table>
              <thead>
                <tr>
                  <th>Atleta</th>
                  <SortTh label="Escalão" field="escalao" sortField={improverSortField} sortAsc={improverSortAsc} onSort={handleImproverSort} />
                  <SortTh label="Lugares ganhos" field="improvedBy" sortField={improverSortField} sortAsc={improverSortAsc} onSort={handleImproverSort} title="Face à última etapa em que correu" />
                </tr>
              </thead>
              <tbody>
                {sortedImprovers.map((imp) => (
                  <tr key={athleteId(imp.athlete)}>
                    <td className="cell-athlete"><AthleteName athlete={imp.athlete} /></td>
                    <td>{shortenEscalaoLabel(imp.athlete.escalao)}</td>
                    <td><span className="delta delta-up">▲ {imp.improvedBy}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : activeSubTab === 'new' ? (
          <TableScroll>
            <table>
              <thead><tr><th>Atleta</th><th>Escalão</th><th>Lugar</th></tr></thead>
              <tbody>
                {newAthletes.map((na) => (
                  <tr key={athleteId(na)}>
                    <td className="cell-athlete"><AthleteName athlete={na} /></td>
                    <td>{shortenEscalaoLabel(na.escalao)}</td>
                    <td><Position value={na.posicao} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : isProvaTab && classificationView === 'byEscalao' ? (
          <div>
            {Object.keys(groupedByEscalao).sort(compareEscalao).map((escalao) => (
              <div key={escalao} className="escalao-group">
                <h4 className="escalao-heading">{escalao}</h4>
                <TableScroll>
                  <table>
                    <thead>
                      <tr>
                        <th>Lugar</th>
                        <th>Atleta</th>
                        <th>Tempo</th>
                        <th className="num">Pts</th>
                        {showVsPrev && <th>Δ lugar</th>}
                        {showVsPrev && <th>Δ tempo</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {[...groupedByEscalao[escalao]].sort((a, b) => a.posicao - b.posicao).map((athlete) => (
                        <tr key={athleteId(athlete)}>
                          <td><Position value={athlete.posicao} /></td>
                          <td className="cell-athlete"><AthleteName athlete={athlete} /></td>
                          <td>{athlete.tempo || '—'}</td>
                          <td className="num">{athlete.pontos}</td>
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
          <TableScroll>
            <table>
              <thead>
                <tr>
                  <th>Lugar</th>
                  <th>Atleta</th>
                  <th>Escalão</th>
                  {isProvaTab && <SortTh label="Tempo" field="tempo" {...sortProps} />}
                  <SortTh label="Pts" field="pontos" className="num" {...sortProps} />
                  {showVsPrev && <th title={`Lugar no escalão vs mesmo GP em ${prevSeasonLabel}`}>Δ lugar</th>}
                  {showVsPrev && isProvaTab && <th title={`Tempo vs mesmo GP em ${prevSeasonLabel}`}>Δ tempo</th>}
                </tr>
              </thead>
              <tbody>
                {sortedAthletes.map((a) => (
                  <tr key={`${athleteId(a)}-${a.escalao}`}>
                    <td><Position value={a.posicao} /></td>
                    <td className="cell-athlete"><AthleteName athlete={a} /></td>
                    <td>{shortenEscalaoLabel(a.escalao)}</td>
                    {isProvaTab && <td>{a.tempo || '—'}</td>}
                    <td className="num">{a.pontos}</td>
                    {showVsPrev && <td><DeltaPos prev={a.prev_season} /></td>}
                    {showVsPrev && isProvaTab && <td><DeltaTime prev={a.prev_season} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </section>
    </>
  );
}
