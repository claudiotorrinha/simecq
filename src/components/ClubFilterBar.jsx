export const ClubFilterBar = ({ clubs, getColor, getShort, isSimecqFn, activeClubs, onToggle, hoveredClub, onHover }) => (
  <div className="club-filter-bar" role="group" aria-label="Clubes nos gráficos">
    {clubs.map((club, idx) => {
      const isSim = isSimecqFn(club.clube);
      const isActive = activeClubs.has(club.clube);
      const isHovered = hoveredClub === club.clube;
      return (
        <button
          key={club.clube}
          type="button"
          className={`club-filter-pill${isActive ? ' active' : ''}${isSim ? ' simecq' : ''}${isHovered ? ' hovered' : ''}`}
          style={{ '--pill-color': getColor(club.clube, idx) }}
          aria-pressed={isActive}
          aria-disabled={isSim || undefined}
          onClick={() => { if (!isSim) onToggle(club.clube); }}
          onMouseEnter={() => onHover(club.clube)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover(club.clube)}
          onBlur={() => onHover(null)}
          title={club.clube}
        >
          <span className="pill-dot" aria-hidden="true" />
          {getShort(club.clube)}
        </button>
      );
    })}
  </div>
);
