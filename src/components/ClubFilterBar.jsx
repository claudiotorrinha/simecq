export const ClubFilterBar = ({ clubs, getColor, getShort, isSimecqFn, activeClubs, onToggle, hoveredClub, onHover }) => (
  <div className="club-filter-bar">
    {clubs.map((club, idx) => {
      const isSim = isSimecqFn(club.clube);
      const isActive = activeClubs.has(club.clube);
      const color = getColor(club.clube, idx);
      const isHovered = hoveredClub === club.clube;
      return (
        <button
          key={club.clube}
          className={`club-filter-pill${isActive ? ' active' : ''}${isSim ? ' simecq' : ''}${isHovered ? ' hovered' : ''}`}
          style={isActive ? { '--pill-color': color, '--pill-color-dim': color + '33' } : undefined}
          onClick={() => { if (!isSim) onToggle(club.clube); }}
          onMouseEnter={() => onHover(club.clube)}
          onMouseLeave={() => onHover(null)}
          title={club.clube}
        >
          <span className="pill-dot" style={{ background: isActive ? color : undefined }} />
          {getShort(club.clube)}
        </button>
      );
    })}
  </div>
);
