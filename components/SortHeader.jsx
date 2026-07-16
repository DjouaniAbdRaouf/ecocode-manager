"use client";

// A clickable table header that drives server-side ordering. `sort` is the
// current DRF `ordering` value (e.g. "total" or "-total"); clicking toggles
// this field between ascending / descending.
export default function SortHeader({ field, sort, onSort, children, align = "left", className = "" }) {
  const asc = sort === field;
  const desc = sort === `-${field}`;
  const active = asc || desc;
  const arrow = asc ? "▲" : desc ? "▼" : "↕";
  const justify = align === "right" ? "justify-end" : "justify-start";

  return (
    <th className={`px-3 py-3 font-medium ${align === "right" ? "text-right" : ""} ${className}`}>
      <button
        type="button"
        onClick={() => onSort(desc ? field : `-${field}`)}
        className={`inline-flex items-center gap-1 ${justify} transition-colors hover:text-ink ${active ? "text-ink" : ""}`}
      >
        {children}
        <span className={`text-[10px] ${active ? "text-jade" : "text-slate2/30"}`}>{arrow}</span>
      </button>
    </th>
  );
}
