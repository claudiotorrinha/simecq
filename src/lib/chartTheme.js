// Recharts styles that follow the CSS theme variables.

export const tooltipTheme = {
  background: 'var(--panel)',
  border: '1px solid var(--rule)',
  borderRadius: '6px',
  boxShadow: '0 12px 28px -16px rgba(0, 0, 0, 0.5)',
  fontFamily: 'var(--font-text)',
};

export const tooltipLabelStyle = {
  color: 'var(--ink)',
  fontWeight: 700,
};

export const tooltipItemStyle = {
  color: 'var(--ink)',
};

export const axisTick = { fontSize: 12, fill: 'var(--ink-2)', fontFamily: 'var(--font-text)' };

// Other clubs in the club charts; SIMECQ is always var(--club). Mid-luminance hues
// that read on both themes and stay clear of the club green.
export const CLUB_PALETTE = ['#5b8def', '#e39b2d', '#a77be0', '#36aebd', '#e0704d', '#cf5f9f', '#b5838d', '#7f95a3', '#c0574f', '#9a8fd8'];
