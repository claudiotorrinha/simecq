import { useEffect, useState } from 'react';

import { formatSeason, formatUpdatedAt } from './lib/format';
import { SEASON_IDS, DEFAULT_SEASON, isKnownSeason, getLatestRaceId, useSeasonData } from './lib/seasons';
import { useHashRoute, shareUrlFor } from './lib/route';
import { RaceStatsView } from './components/RaceStatsView';
import { OverallStatsView } from './components/OverallStatsView';
import { AthleteStatsView } from './components/AthleteStatsView';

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
  const changeTab = (tab) => navigate({ season, tab, detail: null });

  const races = data?.races || [];
  const routeRaceIndex = activeTab === 'race' ? races.findIndex((race) => race.id === route.detail) : -1;
  const raceIndex = routeRaceIndex >= 0 ? routeRaceIndex : races.length - 1;
  const raceData = races[raceIndex];
  const previousRaceData = raceIndex > 0 ? races[raceIndex - 1] : null;
  const selectedRaceId = raceData?.id || getLatestRaceId(data);

  return (
    <div className="dashboard-container">
      <header className="header animate-fade-up">
        <div className="header-toolbar">
          <button
            className="theme-toggle"
            onClick={() => setTheme((currentTheme) => currentTheme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>
        <h1>Troféu Oeiras</h1>
        <p>Dashboard Analítico • SIMECQ</p>
        {SEASON_IDS.length > 1 && (
          <div className="season-picker">
            <span className="season-picker-label">Época</span>
            <div className="view-toggle">
              {SEASON_IDS.map((s) => (
                <button
                  key={s}
                  className={`view-toggle-btn ${s === season ? 'active' : ''}`}
                  onClick={() => changeSeason(s)}
                >
                  {formatSeason(s)}
                </button>
              ))}
            </div>
          </div>
        )}
        {data?.updated_at && (
          <p className="updated-at">Dados atualizados a {formatUpdatedAt(data.updated_at)}</p>
        )}
      </header>

      <div className="tabs animate-fade-up">
        <button className={`tab-btn ${activeTab === 'race' ? 'active' : ''}`} onClick={() => changeTab('race')}>Vista da Etapa</button>
        <button className={`tab-btn ${activeTab === 'overall' ? 'active' : ''}`} onClick={() => changeTab('overall')}>Vista Geral</button>
        <button className={`tab-btn ${activeTab === 'athlete' ? 'active' : ''}`} onClick={() => changeTab('athlete')}>Vista por Atleta</button>
      </div>

      {!data || !races.length ? (
        <div className="flex-center" style={{ minHeight: '40vh' }}>
          <p style={{ color: 'var(--muted)' }}>{data ? 'Ainda não há provas nesta época.' : 'A carregar dados...'}</p>
        </div>
      ) : (
        <div className="animate-fade-up" key={`${season}-${activeTab}`}>
          {activeTab === 'race' ? (
            <RaceStatsView
              data={data}
              raceData={raceData}
              previousRaceData={previousRaceData}
              selectedRaceId={selectedRaceId}
              setSelectedRaceId={(raceId) => navigate({ season, tab: 'race', detail: raceId })}
            />
          ) : activeTab === 'overall' ? (
            <OverallStatsView data={data} />
          ) : (
            <AthleteStatsView
              data={data}
              theme={theme}
              athleteSlug={route.detail}
              onSelectAthlete={(slug) => navigate({ season, tab: 'athlete', detail: slug })}
              shareUrl={(slug) => shareUrlFor({ season, tab: 'athlete', detail: slug })}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default App;
