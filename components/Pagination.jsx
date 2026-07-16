"use client";

// Server-side pagination controls for the list pages. `count` is the total
// number of rows (DRF's response.count); `pageSize` mirrors the API PAGE_SIZE.
export default function Pagination({ page, count, pageSize = 20, onPage }) {
  const pages = Math.max(1, Math.ceil((count || 0) / pageSize));
  if (count === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, count);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-slate2/60">{from}–{to} sur {count}</p>
      <div className="flex items-center gap-2">
        <button onClick={() => onPage(page - 1)} disabled={page <= 1}
          className="rounded-lg border border-mist px-3 py-1.5 font-medium text-slate2/70 hover:border-jade disabled:opacity-40 disabled:hover:border-mist">
          Précédent
        </button>
        <span className="text-slate2/60">Page {page} / {pages}</span>
        <button onClick={() => onPage(page + 1)} disabled={page >= pages}
          className="rounded-lg border border-mist px-3 py-1.5 font-medium text-slate2/70 hover:border-jade disabled:opacity-40 disabled:hover:border-mist">
          Suivant
        </button>
      </div>
    </div>
  );
}
