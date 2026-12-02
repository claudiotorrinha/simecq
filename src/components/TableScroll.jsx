export const TableScroll = ({ children, className = '' }) => (
  <div className="table-scroll-area">
    <div className={`table-wrapper${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  </div>
);
