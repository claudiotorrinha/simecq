import { useState } from 'react';
import { Trophy, Star, Hash } from 'lucide-react';
import { ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from 'recharts';
import { formatRaceLabel, shortenEscalaoLabel, formatAthleteWithDorsal, compareEscalao } from '../lib/format';
import { tooltipTheme, tooltipLabelStyle, tooltipItemStyle } from '../lib/chartTheme';
import { useIsMobile } from '../lib/useIsMobile';
import { TableScroll } from './TableScroll';
import { renderMedal } from './Medal';
import { ClubFilterBar } from './ClubFilterBar';

export function OverallStatsView({ data }) {
  const [classificationView, setClassificationView] = useState('general');
  const [generalSortField, setGeneralSortField] = useState('posicao_escalao');
  const [generalSortAsc, setGeneralSortAsc] = useState(true);
  const [chart1View, setChart1View] = useState('position');
  const [chart2View, setChart2View] = useState('points');
  const [activeClubs, setActiveClubs] = useState(() => {
    const defaultKeywords = ['simecq', 'leião', 'queijas', 'leceia', 'lage'];
    return new Set(
      data.overall_club_rankings
        .filter(c => defaultKeywords.some(kw => c.clube.toLowerCase().includes(kw)))
        .map(c => c.clube)
    );
  });
  const [hoveredClub, setHoveredClub] = useState(null);
  const toggleClub = (name) => setActiveClubs(prev => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });

  // Renders a permanent value label at the last (rightmost) data point of a line
  const makeEndLabel = (dataLength, color, formatter, dimmed, emphasize = false) => ({ x, y, value, index }) => {
    if (index !== dataLength - 1 || value == null) return null;
    const labelText = formatter(value);
    const fontSize = emphasize ? 12 : 10;
    const labelX = x + 8;
    const labelOpacity = emphasize ? 1 : (dimmed ? 0.15 : 1);
    const textLength = String(labelText).length;
    const labelWidth = emphasize
      ? Math.max(18, textLength * fontSize * 0.45 + 6)
      : 0;

    return (
      <g>
        {emphasize && (
          <rect
            x={labelX - 4}
            y={y - fontSize / 2 - 3}
            width={labelWidth}
            height={fontSize + 6}
            rx={4}
            fill="var(--background)"
            opacity={0.92}
          />
        )}
        <text
          x={labelX}
          y={y}
          fill={color}
          fontSize={fontSize}
          fontWeight={emphasize ? 800 : 700}
          dominantBaseline="middle"
          style={{
            pointerEvents: 'none',
            opacity: labelOpacity,
            paintOrder: emphasize ? 'stroke' : undefined,
            stroke: emphasize ? 'var(--background)' : undefined,
            strokeWidth: emphasize ? 4 : undefined,
          }}
        >
          {labelText}
        </text>
      </g>
    );
  };
  const isMobile = useIsMobile();
  // `simecq` flag is set by update_data.py (is_simecq); club names can differ slightly per race
  const simecqNames = new Set(
    [...data.overall_club_rankings, ...data.races.flatMap((race) => race.club_rankings)]
      .filter((club) => club.simecq)
      .map((club) => club.clube)
  );
  const simecqClub = data.overall_club_rankings.find((club) => club.simecq);
  const top10Clubs = [...data.overall_club_rankings].sort((a, b) => a.posicao - b.posicao).slice(0, 10);

  const CLUB_PALETTE = ['#3b82f6', '#f59e0b', '#8b5cf6', '#06b6d4', '#f97316', '#ec4899', '#84cc16', '#14b8a6', '#ef4444', '#a78bfa'];
  const isSimecq = (name) => simecqNames.has(name);
  const getClubColor = (clubName, index) => isSimecq(clubName) ? '#22c55e' : CLUB_PALETTE[index % CLUB_PALETTE.length];
  const getShortName = (clubName) => {
    if (isSimecq(clubName)) return 'SIMECQ';
    const low = clubName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (low.includes('sporting')) return 'Linda-a-Pastora';
    if (low.includes('tejo')) return 'Run Tejo';
    if (low.includes('valejas') || low.includes('atletico')) return 'Valejas';

    const dash = clubName.match(/[-–]\s*([A-Z]{2,})$/);
    if (dash) return dash[1];
    const paren = clubName.match(/\(([A-Z]{2,})\)/);
    if (paren) return paren[1];
    const words = clubName.replace(/[“”"]/g, '').split(/\s+/)
      .filter(w => w.length > 3 && !/^(de|da|do|dos|das|e|a|o|os|as|em|no|na|1º|2º)$/i.test(w));
    return words.slice(-2).join(' ');
  };

  // Per-race chart data: position and points in each individual race
  const perRaceChartData = data.races.map(race => {
    const entry = { raceName: formatRaceLabel(race.id) };
    top10Clubs.forEach(club => {
      const r = race.club_rankings.find(c => c.clube === club.clube);
      entry[`pos_${club.clube}`] = r?.posicao ?? null;
      entry[`pts_${club.clube}`] = r?.pontos ?? null;
    });
    return entry;
  });

  // Cumulative chart data: running points total + global position after each race
  const runningPts = {};
  const cumulativeChartData = data.races.map(race => {
    race.club_rankings.forEach(c => {
      runningPts[c.clube] = (runningPts[c.clube] || 0) + c.pontos;
    });
    const sorted = Object.entries(runningPts).sort((a, b) => b[1] - a[1]);
    const posMap = Object.fromEntries(sorted.map(([clube], idx) => [clube, idx + 1]));
    const entry = { raceName: formatRaceLabel(race.id) };
    top10Clubs.forEach(club => {
      entry[`cumpts_${club.clube}`] = runningPts[club.clube] || 0;
      entry[`cumpos_${club.clube}`] = posMap[club.clube] || null;
    });
    return entry;
  });

  const byEsc = {};
  data.best_athletes.forEach(a => { if (!byEsc[a.escalao]) byEsc[a.escalao] = []; byEsc[a.escalao].push(a); });

  const generalRanking = [...data.best_athletes];

  const sortedGeneralRanking = [...generalRanking].sort((a, b) => {
    if (a[generalSortField] < b[generalSortField]) return generalSortAsc ? -1 : 1;
    if (a[generalSortField] > b[generalSortField]) return generalSortAsc ? 1 : -1;
    return a.posicao_escalao - b.posicao_escalao || b.pontos - a.pontos;
  });

  const colPos = { width: '12%' };
  const colName = { width: '48%' };
  const colPts = { width: '20%' };
  const colPart = { width: '20%' };
  const colEsc = { width: '24%' };

  const handleGeneralSort = (field) => {
    setGeneralSortAsc((currentDirection) => (
      generalSortField === field ? !currentDirection : field === 'posicao_escalao'
    ));
    setGeneralSortField(field);
  };

  const generalSortArrow = (field) => {
    if (generalSortField !== field) return ' ↕';
    return generalSortAsc ? ' ↑' : ' ↓';
  };

  return (
    <div className="bento-grid">
      <div className="bento-item" style={{ gridColumn: 'span 12' }}>
        <div className="item-title"><Trophy size={16} /> Top 10 Clubes — Visão Geral</div>
        {simecqClub && (() => {
          const sortedClubs = [...data.overall_club_rankings].sort((a, b) => a.posicao - b.posicao);
          const clubAbove = sortedClubs.find(c => c.posicao === simecqClub.posicao - 1);
          const pointsToClimb = clubAbove ? Math.ceil(clubAbove.pontos - simecqClub.pontos) : null;
          const racesWithSimecq = data.races.filter(r => r.simecq_results.length > 0).length;
          const avgAthletes = (data.races.reduce((s, r) => s + r.simecq_results.length, 0) / racesWithSimecq).toFixed(1);
          const avgPoints = Math.round(data.races.reduce((s, r) => s + r.simecq_results.reduce((ps, a) => ps + a.pontos, 0), 0) / racesWithSimecq);
          return (
            <div className="simecq-stats-bar">
              <div className="simecq-stat">
                <span className="simecq-stat-value">{Math.round(simecqClub.pontos)}</span>
                <span className="simecq-stat-label">Pontos do clube</span>
              </div>
              <div className="simecq-stat-divider" />
              <div className="simecq-stat">
                <span className="simecq-stat-value">#{simecqClub.posicao}</span>
                <span className="simecq-stat-label">Posição atual</span>
              </div>
              <div className="simecq-stat-divider" />
              <div className="simecq-stat">
                <span className="simecq-stat-value simecq-stat-climb">
                  {pointsToClimb !== null ? `+${pointsToClimb}` : '—'}
                </span>
                <span className="simecq-stat-label">Pts p/ subir posição</span>
              </div>
              <div className="simecq-stat-divider" />
              <div className="simecq-stat">
                <span className="simecq-stat-value">{avgAthletes}</span>
                <span className="simecq-stat-label">Média atletas / etapa</span>
              </div>
              <div className="simecq-stat-divider" />
              <div className="simecq-stat">
                <span className="simecq-stat-value">{avgPoints}</span>
                <span className="simecq-stat-label">Média pontos / etapa</span>
              </div>
            </div>
          );
        })()}

        {/* Shared club filter bar */}
        <ClubFilterBar
          clubs={top10Clubs}
          getColor={getClubColor}
          getShort={getShortName}
          isSimecqFn={isSimecq}
          activeClubs={activeClubs}
          onToggle={toggleClub}
          hoveredClub={hoveredClub}
          onHover={setHoveredClub}
        />

        {/* Chart 1 — Per-race results */}
        <div style={{ marginTop: '1.5rem' }}>
          <div className="club-chart-header">
            <span className="club-chart-title">Resultados por Etapa</span>
            <div className="view-toggle">
              <button className={`view-toggle-btn ${chart1View === 'position' ? 'active' : ''}`} onClick={() => setChart1View('position')}>Posição</button>
              <button className={`view-toggle-btn ${chart1View === 'points' ? 'active' : ''}`} onClick={() => setChart1View('points')}>Pontos</button>
            </div>
          </div>
          <div style={{ width: '100%', height: '280px', marginTop: '0.75rem' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={perRaceChartData} margin={{ top: 8, right: 56, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="raceName" stroke="var(--muted)" tick={{ fontSize: isMobile ? 8 : 10 }} />
                <YAxis
                  reversed={chart1View === 'position'}
                  domain={chart1View === 'position' ? [1, 'dataMax'] : [0, 'auto']}
                  stroke="var(--muted)"
                  tick={{ fontSize: 10 }}
                  allowDecimals={false}
                  width={32}
                  tickFormatter={chart1View === 'position' ? (v) => `${v}º` : undefined}
                />
                <Tooltip
                  contentStyle={tooltipTheme}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={(value, name) => {
                    const clubName = name.replace(/^(pos|pts)_/, '');
                    return [chart1View === 'position' ? `${value}º` : value, getShortName(clubName)];
                  }}
                  itemSorter={(item) => chart1View === 'position' ? item.value : -item.value}
                />
                {top10Clubs.map((club, idx) => {
                  if (!activeClubs.has(club.clube)) return null;
                  const isSim = isSimecq(club.clube);
                  const dimmed = hoveredClub && hoveredClub !== club.clube;
                  const color = getClubColor(club.clube, idx);
                  const fmt1 = chart1View === 'position' ? v => `${v}º` : v => v;
                  return (
                    <Line
                      key={club.clube}
                      type="monotone"
                      dataKey={chart1View === 'position' ? `pos_${club.clube}` : `pts_${club.clube}`}
                      stroke={color}
                      strokeWidth={isSim ? (hoveredClub === club.clube ? 5 : 3.5) : (hoveredClub === club.clube ? 3 : 1.5)}
                      strokeOpacity={dimmed ? 0.12 : (isSim ? 1 : 0.85)}
                      dot={isSim ? { r: 5, fill: '#22c55e', stroke: 'var(--background)', strokeWidth: 2 } : { r: 3, fillOpacity: dimmed ? 0.1 : 1 }}
                      activeDot={{ r: isSim ? 8 : 6, onMouseEnter: () => setHoveredClub(club.clube), onMouseLeave: () => setHoveredClub(null) }}
                      label={makeEndLabel(perRaceChartData.length, color, fmt1, dimmed, isSim)}
                      name={club.clube}
                      connectNulls
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2 — Cumulative evolution */}
        <div style={{ marginTop: '2rem' }}>
          <div className="club-chart-header">
            <span className="club-chart-title">Evolução Acumulada</span>
            <div className="view-toggle">
              <button className={`view-toggle-btn ${chart2View === 'position' ? 'active' : ''}`} onClick={() => setChart2View('position')}>Posição</button>
              <button className={`view-toggle-btn ${chart2View === 'points' ? 'active' : ''}`} onClick={() => setChart2View('points')}>Pontos</button>
            </div>
          </div>
          <div style={{ width: '100%', height: '280px', marginTop: '0.75rem' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={cumulativeChartData} margin={{ top: 8, right: 56, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="raceName" stroke="var(--muted)" tick={{ fontSize: isMobile ? 8 : 10 }} />
                <YAxis
                  reversed={chart2View === 'position'}
                  domain={chart2View === 'position' ? [1, 'dataMax'] : [0, 'auto']}
                  stroke="var(--muted)"
                  tick={{ fontSize: 10 }}
                  allowDecimals={false}
                  width={32}
                  tickFormatter={chart2View === 'position' ? (v) => `${v}º` : undefined}
                />
                <Tooltip
                  contentStyle={tooltipTheme}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                  formatter={(value, name) => {
                    const clubName = name.replace(/^(cumpos|cumpts)_/, '');
                    return [chart2View === 'position' ? `${value}º` : value, getShortName(clubName)];
                  }}
                  itemSorter={(item) => chart2View === 'position' ? item.value : -item.value}
                />
                {top10Clubs.map((club, idx) => {
                  if (!activeClubs.has(club.clube)) return null;
                  const isSim = isSimecq(club.clube);
                  const dimmed = hoveredClub && hoveredClub !== club.clube;
                  const color = getClubColor(club.clube, idx);
                  const fmt2 = chart2View === 'position' ? v => `${v}º` : v => v;
                  return (
                    <Line
                      key={club.clube}
                      type="monotone"
                      dataKey={chart2View === 'position' ? `cumpos_${club.clube}` : `cumpts_${club.clube}`}
                      stroke={color}
                      strokeWidth={isSim ? (hoveredClub === club.clube ? 5 : 3.5) : (hoveredClub === club.clube ? 3 : 1.5)}
                      strokeOpacity={dimmed ? 0.12 : (isSim ? 1 : 0.85)}
                      dot={isSim ? { r: 5, fill: '#22c55e', stroke: 'var(--background)', strokeWidth: 2 } : { r: 3, fillOpacity: dimmed ? 0.1 : 1 }}
                      activeDot={{ r: isSim ? 8 : 6, onMouseEnter: () => setHoveredClub(club.clube), onMouseLeave: () => setHoveredClub(null) }}
                      label={makeEndLabel(cumulativeChartData.length, color, fmt2, dimmed, isSim)}
                      name={club.clube}
                      connectNulls
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bento-item" style={{ gridColumn: 'span 12' }}>
        <div className="item-title"><Hash size={16} /> Classificações</div>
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

        {classificationView === 'general' ? (
          <TableScroll>
            <table>
              <thead>
                <tr>
                  <th className="sortable-header" style={colPos} onClick={() => handleGeneralSort('posicao_escalao')}>Pos{generalSortArrow('posicao_escalao')}</th>
                  <th style={colName}>Atleta</th>
                  <th style={colEsc}>Escalão</th>
                  <th className="sortable-header" style={colPts} onClick={() => handleGeneralSort('pontos')}>Pontos{generalSortArrow('pontos')}</th>
                  <th className="sortable-header" style={colPart} onClick={() => handleGeneralSort('participacoes')}>Participações{generalSortArrow('participacoes')}</th>
                </tr>
              </thead>
              <tbody>
                {sortedGeneralRanking.map((athlete) => (
                  <tr key={`${athlete.dorsal}-${athlete.escalao}`} className={athlete.posicao_escalao <= 15 ? 'highlight-row' : ''}>
                    <td>{renderMedal(athlete.posicao_escalao)}</td>
                    <td>{formatAthleteWithDorsal(athlete)}</td>
                    <td>{shortenEscalaoLabel(athlete.escalao)}</td>
                    <td>{athlete.pontos}</td>
                    <td>{athlete.participacoes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : (
          Object.keys(byEsc).sort(compareEscalao).map(esc => {
            const ats = [...byEsc[esc]].sort((a, b) => a.posicao_escalao - b.posicao_escalao);
            return (
              <div key={esc} className="escalao-section">
                <div className="escalao-heading">{esc}</div>
                <TableScroll>
                  <table>
                    <thead><tr><th style={colPos}>Pos</th><th style={colName}>Atleta</th><th style={colPts}>Pontos</th><th style={colPart}>Participações</th></tr></thead>
                    <tbody>
                      {ats.map((a, i) => (
                        <tr key={i} className={a.posicao_escalao <= 15 ? 'highlight-row' : ''}>
                          <td>{a.posicao_escalao <= 15 && <Star size={10} fill="var(--success)" stroke="none" style={{ marginRight: 4 }} />}{renderMedal(a.posicao_escalao)}</td>
                          <td>{formatAthleteWithDorsal(a)}</td><td>{a.pontos}</td><td>{a.participacoes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableScroll>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
