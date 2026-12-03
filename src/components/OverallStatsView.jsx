import { useState } from 'react';
import { ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line } from 'recharts';
import { formatRaceLabel, shortenEscalaoLabel, compareEscalao, ordinal, formatNumber } from '../lib/format';
import { tooltipTheme, tooltipLabelStyle, tooltipItemStyle, axisTick, CLUB_PALETTE } from '../lib/chartTheme';
import { useIsMobile } from '../lib/useIsMobile';
import { TableScroll } from './TableScroll';
import { Position } from './Medal';
import { ClubFilterBar } from './ClubFilterBar';
import { SortTh } from './SortTh';
import { AthleteName } from './AthleteName';

const TOP_ESCALAO = 15; // highlighted rows: top 15 of the escalão

// Dot renderer that also writes the value next to the line's last point.
// (Recharts 3 `label` on <Line> doesn't reach the DOM here, so the value is drawn with the dot.)
const makeDot = ({ lastIndex, color, formatter, dimmed, isSim }) => function ClubDot({ cx, cy, index, value }) {
  if (cx == null || cy == null || value == null) return <g key={`dot-${index}`} />;
  const r = isSim ? 5 : 3;
  return (
    <g key={`dot-${index}`} opacity={dimmed ? 0.12 : 1}>
      <circle cx={cx} cy={cy} r={r} fill={color} stroke={isSim ? 'var(--panel)' : 'none'} strokeWidth={isSim ? 2 : 0} />
      {index === lastIndex && (
        <text
          x={cx + 9}
          y={cy}
          fill={color}
          fontSize={isSim ? 13 : 11}
          fontWeight={isSim ? 800 : 700}
          dominantBaseline="middle"
          style={{ pointerEvents: 'none', paintOrder: 'stroke', stroke: 'var(--panel)', strokeWidth: 4 }}
        >
          {formatter(value)}
        </text>
      )}
    </g>
  );
};

function ClubLineChart({ title, mode, onModeChange, chartData, keyFor, clubs, activeClubs, hoveredClub, onHover, getColor, getShort, isSimecq, isMobile }) {
  const fmt = mode === 'position' ? (v) => `${v}.º` : (v) => v;
  return (
    <div className="panel">
      <div className="section-head">
        <h4 className="section-title">{title}</h4>
        <div className="segmented" role="group" aria-label={`${title}: mostrar`}>
          <button type="button" className={`segmented-btn${mode === 'position' ? ' active' : ''}`} aria-pressed={mode === 'position'} onClick={() => onModeChange('position')}>Lugar</button>
          <button type="button" className={`segmented-btn${mode === 'points' ? ' active' : ''}`} aria-pressed={mode === 'points'} onClick={() => onModeChange('points')}>Pontos</button>
        </div>
      </div>
      <div className="chart-box" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={chartData} margin={{ top: 8, right: 44, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis dataKey="raceName" stroke="var(--rule)" tick={{ ...axisTick, fontSize: isMobile ? 10 : 12 }} />
            <YAxis
              reversed={mode === 'position'}
              domain={mode === 'position' ? [1, 'dataMax'] : [0, 'auto']}
              stroke="var(--rule)"
              tick={axisTick}
              allowDecimals={false}
              width={36}
              tickFormatter={mode === 'position' ? (v) => `${v}.º` : undefined}
            />
            <Tooltip
              contentStyle={tooltipTheme}
              itemStyle={tooltipItemStyle}
              labelStyle={tooltipLabelStyle}
              formatter={(value, name) => [fmt(value), getShort(name)]}
              itemSorter={(item) => (mode === 'position' ? item.value : -item.value)}
            />
            {clubs.map((club, idx) => {
              if (!activeClubs.has(club.clube)) return null;
              const isSim = isSimecq(club.clube);
              const dimmed = hoveredClub && hoveredClub !== club.clube;
              const color = getColor(club.clube, idx);
              return (
                <Line
                  key={club.clube}
                  type="monotone"
                  dataKey={keyFor(club.clube)}
                  stroke={color}
                  strokeWidth={isSim ? (hoveredClub === club.clube ? 5 : 3.5) : (hoveredClub === club.clube ? 3 : 1.75)}
                  strokeOpacity={dimmed ? 0.12 : 1}
                  dot={makeDot({ lastIndex: chartData.length - 1, color, formatter: fmt, dimmed, isSim })}
                  activeDot={{ r: isSim ? 7 : 5, onMouseEnter: () => onHover(club.clube), onMouseLeave: () => onHover(null) }}
                  name={club.clube}
                  connectNulls
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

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
  const isMobile = useIsMobile();

  const toggleClub = (name) => setActiveClubs(prev => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });

  // `simecq` flag is set by update_data.py (is_simecq); club names can differ slightly per race
  const simecqNames = new Set(
    [...data.overall_club_rankings, ...data.races.flatMap((race) => race.club_rankings)]
      .filter((club) => club.simecq)
      .map((club) => club.clube)
  );
  const isSimecq = (name) => simecqNames.has(name);
  const sortedClubs = [...data.overall_club_rankings].sort((a, b) => a.posicao - b.posicao);
  const simecqClub = sortedClubs.find((club) => club.simecq);
  const top10Clubs = sortedClubs.slice(0, 10);

  const getClubColor = (clubName, index) => (isSimecq(clubName) ? 'var(--club)' : CLUB_PALETTE[index % CLUB_PALETTE.length]);
  const getShortName = (clubName) => {
    if (isSimecq(clubName)) return 'SIMECQ';
    const low = clubName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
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
    const entry = { raceName: formatRaceLabel(race.id).replace(/^GP\s+/, '') };
    top10Clubs.forEach(club => {
      const r = race.club_rankings.find(c => c.clube === club.clube);
      entry[`pos_${club.clube}`] = r?.posicao ?? null;
      entry[`pts_${club.clube}`] = r?.pontos ?? null;
    });
    return entry;
  });

  // Cumulative chart data: running points total + position after each race
  const runningPts = {};
  const cumulativeChartData = data.races.map(race => {
    race.club_rankings.forEach(c => { runningPts[c.clube] = (runningPts[c.clube] || 0) + c.pontos; });
    const sorted = Object.entries(runningPts).sort((a, b) => b[1] - a[1]);
    const posMap = Object.fromEntries(sorted.map(([clube], idx) => [clube, idx + 1]));
    const entry = { raceName: formatRaceLabel(race.id).replace(/^GP\s+/, '') };
    top10Clubs.forEach(club => {
      entry[`cumpts_${club.clube}`] = runningPts[club.clube] || 0;
      entry[`cumpos_${club.clube}`] = posMap[club.clube] || null;
    });
    return entry;
  });

  // Headline numbers
  const clubAbove = simecqClub && sortedClubs.find(c => c.posicao === simecqClub.posicao - 1);
  const clubBelow = simecqClub && sortedClubs.find(c => c.posicao === simecqClub.posicao + 1);
  const racesWithSimecq = data.races.filter(r => r.simecq_results.length > 0).length || 1;
  const avgAthletes = data.races.reduce((s, r) => s + r.simecq_results.length, 0) / racesWithSimecq;
  const avgPoints = data.races.reduce((s, r) => s + r.simecq_results.reduce((ps, a) => ps + a.pontos, 0), 0) / racesWithSimecq;

  const byEsc = {};
  data.best_athletes.forEach(a => { (byEsc[a.escalao] ||= []).push(a); });

  const sortedGeneralRanking = [...data.best_athletes].sort((a, b) => {
    if (a[generalSortField] < b[generalSortField]) return generalSortAsc ? -1 : 1;
    if (a[generalSortField] > b[generalSortField]) return generalSortAsc ? 1 : -1;
    return a.posicao_escalao - b.posicao_escalao || b.pontos - a.pontos;
  });

  const handleGeneralSort = (field) => {
    setGeneralSortAsc((currentDirection) => (generalSortField === field ? !currentDirection : field === 'posicao_escalao'));
    setGeneralSortField(field);
  };
  const sortProps = { sortField: generalSortField, sortAsc: generalSortAsc, onSort: handleGeneralSort };

  const chartProps = {
    clubs: top10Clubs, activeClubs, hoveredClub, onHover: setHoveredClub,
    getColor: getClubColor, getShort: getShortName, isSimecq, isMobile,
  };

  return (
    <>
      {simecqClub ? (
        <section aria-labelledby="standings-title">
          <h2 id="standings-title" className="standings-hero">
            {ordinal(simecqClub.posicao)} lugar entre {sortedClubs.length} clubes, com {formatNumber(Math.round(simecqClub.pontos))} pontos.
          </h2>
          <p className="standings-sub">
            {clubAbove
              ? `Faltam ${formatNumber(Math.ceil(clubAbove.pontos - simecqClub.pontos))} pontos para alcançar ${getShortName(clubAbove.clube)}, em ${ordinal(clubAbove.posicao)}.`
              : clubBelow
                ? `Lidera com ${formatNumber(Math.round(simecqClub.pontos - clubBelow.pontos))} pontos de vantagem sobre ${getShortName(clubBelow.clube)}.`
                : 'Lidera a classificação de clubes.'}
            {' '}Em média, {formatNumber(Math.round(avgAthletes * 10) / 10)} atletas e {formatNumber(Math.round(avgPoints))} pontos por etapa.
          </p>
        </section>
      ) : (
        <p className="state-msg">A SIMECQ ainda não aparece na classificação de clubes desta época.</p>
      )}

      <section className="section" aria-labelledby="clubs-title">
        <div className="section-head">
          <div>
            <h3 id="clubs-title" className="section-title">Os 10 primeiros clubes, etapa a etapa</h3>
            <p className="section-note">Escolha os clubes a comparar. A SIMECQ está sempre visível.</p>
          </div>
        </div>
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
        <div className="chart-pair">
          <ClubLineChart
            title="Resultado em cada etapa"
            mode={chart1View}
            onModeChange={setChart1View}
            chartData={perRaceChartData}
            keyFor={(club) => `${chart1View === 'position' ? 'pos' : 'pts'}_${club}`}
            {...chartProps}
          />
          <ClubLineChart
            title="Acumulado da época"
            mode={chart2View}
            onModeChange={setChart2View}
            chartData={cumulativeChartData}
            keyFor={(club) => `${chart2View === 'position' ? 'cumpos' : 'cumpts'}_${club}`}
            {...chartProps}
          />
        </div>
      </section>

      <section className="section" aria-labelledby="ranking-title">
        <div className="section-head">
          <div>
            <h3 id="ranking-title" className="section-title">Classificação dos atletas</h3>
            <p className="section-note">Lugar de cada atleta da SIMECQ na geral do seu escalão. A barra verde marca o top {TOP_ESCALAO}.</p>
          </div>
          <div className="segmented" role="group" aria-label="Organização da tabela">
            <button type="button" className={`segmented-btn${classificationView === 'general' ? ' active' : ''}`} aria-pressed={classificationView === 'general'} onClick={() => setClassificationView('general')}>Todos</button>
            <button type="button" className={`segmented-btn${classificationView === 'byEscalao' ? ' active' : ''}`} aria-pressed={classificationView === 'byEscalao'} onClick={() => setClassificationView('byEscalao')}>Por escalão</button>
          </div>
        </div>

        {classificationView === 'general' ? (
          <TableScroll>
            <table>
              <thead>
                <tr>
                  <SortTh label="Lugar" field="posicao_escalao" {...sortProps} />
                  <th>Atleta</th>
                  <th>Escalão</th>
                  <SortTh label="Pontos" field="pontos" className="num" {...sortProps} />
                  <SortTh label="Etapas" field="participacoes" className="num" {...sortProps} />
                </tr>
              </thead>
              <tbody>
                {sortedGeneralRanking.map((athlete) => (
                  <tr key={`${athlete.athlete_key || athlete.dorsal}-${athlete.escalao}`} className={athlete.posicao_escalao <= TOP_ESCALAO ? 'highlight-row' : ''}>
                    <td><Position value={athlete.posicao_escalao} /></td>
                    <td className="cell-athlete"><AthleteName athlete={athlete} /></td>
                    <td>{shortenEscalaoLabel(athlete.escalao)}</td>
                    <td className="num">{athlete.pontos}</td>
                    <td className="num">{athlete.participacoes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : (
          Object.keys(byEsc).sort(compareEscalao).map(esc => (
            <div key={esc} className="escalao-group">
              <h4 className="escalao-heading">{esc}</h4>
              <TableScroll>
                <table>
                  <thead><tr><th>Lugar</th><th>Atleta</th><th className="num">Pontos</th><th className="num">Etapas</th></tr></thead>
                  <tbody>
                    {[...byEsc[esc]].sort((a, b) => a.posicao_escalao - b.posicao_escalao).map((a) => (
                      <tr key={a.athlete_key || a.dorsal} className={a.posicao_escalao <= TOP_ESCALAO ? 'highlight-row' : ''}>
                        <td><Position value={a.posicao_escalao} /></td>
                        <td className="cell-athlete"><AthleteName athlete={a} /></td>
                        <td className="num">{a.pontos}</td>
                        <td className="num">{a.participacoes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </div>
          ))
        )}
      </section>
    </>
  );
}
