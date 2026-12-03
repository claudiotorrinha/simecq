import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

import logo from './assets/logo_simecq.png';
import { formatSeason, formatUpdatedAt } from './lib/format';
import { SEASON_IDS, DEFAULT_SEASON, isKnownSeason, getLatestRaceId, useSeasonData } from './lib/seasons';
import { useHashRoute, shareUrlFor } from './lib/route';
import { RaceStatsView } from './components/RaceStatsView';
import { OverallStatsView } from './components/OverallStatsView';
import { AthleteStatsView } from './components/AthleteStatsView';

const VIEWS = [
  { tab: 'race', label: 'Etapa' },
  { tab: 'overall', label: 'Geral' },
  { tab: 'athlete', label: 'Atleta' },
];

function App() {
  const [route, navigate] = useHashRoute();
  const season = isKnownSeason(route.season) ? route.season : DEFAULT_SEASON;
  const activeTab = route.tab || 'race'; // 'race' | 'overall' | 'athlete'
  const data = useSeasonData(season);

  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('oeiras-dashboard-theme');
    if (saved) return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('oeiras-dashboard-theme', theme);
  }, [theme]);

  // Switching season keeps the tab (and the athlete, matched by name).
  const changeSeason = (nextSeason) =>
    navigate({ season: nextSeason, tab: activeTab, detail: activeTab === 'athlete' ? route.detail : null });
  const changeTab = (tab) => {
    if (tab !== activeTab) window.scrollTo(0, 0);
    navigate({ season, tab, detail: null });
  };

  const races = data?.races || [];
  const routeRaceIndex = activeTab === 'race' ? races.findIndex((race) => race.id === route.detail) : -1;
  const raceIndex = routeRaceIndex >= 0 ? routeRaceIndex : races.length - 1;
  const raceData = races[raceIndex];
  const previousRaceData = raceIndex > 0 ? races[raceIndex - 1] : null;
  const selectedRaceId = raceData?.id || getLatestRaceId(data);
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <div className="app">
      <header className="masthead">
        <div className="masthead-brand">
          <img className="masthead-logo" src={logo} alt="SIMECQ running & trail" />
          <div>
            <h1 className="masthead-title">SIMECQ no Troféu CM Oeiras</h1>
            {data?.updated_at && (
              <p className="masthead-meta">Dados atualizados a {formatUpdatedAt(data.updated_at)}</p>
            )}
          </div>
        </div>
        <div className="masthead-controls">
          {SEASON_IDS.length > 1 && (
            <div className="segmented" role="group" aria-label="Época">
              {SEASON_IDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`segmented-btn${s === season ? ' active' : ''}`}
                  aria-pressed={s === season}
                  onClick={() => changeSeason(s)}
                >
                  {formatSeason(s)}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme(nextTheme)}
            aria-label={nextTheme === 'light' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            title={nextTheme === 'light' ? 'Modo claro' : 'Modo escuro'}
          >
            {nextTheme === 'light' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      <nav className="viewnav" aria-label="Vistas">
        {VIEWS.map(({ tab, label }) => (
          <button
            key={tab}
            type="button"
            className="viewnav-btn"
            aria-current={activeTab === tab ? 'page' : undefined}
            onClick={() => changeTab(tab)}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="view">
        {!data || !races.length ? (
          <p className="state-msg">{data ? 'Ainda não há provas nesta época.' : 'A carregar dados…'}</p>
        ) : activeTab === 'race' ? (
          <RaceStatsView
            key={season}
            data={data}
            raceData={raceData}
            previousRaceData={previousRaceData}
            selectedRaceId={selectedRaceId}
            setSelectedRaceId={(raceId) => navigate({ season, tab: 'race', detail: raceId })}
          />
        ) : activeTab === 'overall' ? (
          <OverallStatsView key={season} data={data} />
        ) : (
          <AthleteStatsView
            key={season}
            data={data}
            athleteSlug={route.detail}
            onSelectAthlete={(slug) => navigate({ season, tab: 'athlete', detail: slug })}
            shareUrl={(slug) => shareUrlFor({ season, tab: 'athlete', detail: slug })}
          />
        )}
      </main>
    </div>
  );
}

export default App;
