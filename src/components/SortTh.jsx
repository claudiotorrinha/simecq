// Sortable table header: a real button (keyboard accessible) plus aria-sort.
export function SortTh({ label, field, sortField, sortAsc, onSort, className = '', title }) {
  const active = sortField === field;
  const ariaSort = active ? (sortAsc ? 'ascending' : 'descending') : 'none';
  return (
    <th className={className} aria-sort={ariaSort} title={title}>
      <button type="button" className="sort-btn" onClick={() => onSort(field)}>
        {label}
        <span className="sort-arrow" aria-hidden="true">{active ? (sortAsc ? '↑' : '↓') : '↕'}</span>
      </button>
    </th>
  );
}
