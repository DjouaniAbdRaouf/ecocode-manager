// Centered error state with an alert icon and optional retry. Shown when a
// request FAILS (network, 403 "No shop", 500…) — not for empty results, which
// each page renders as its own empty table row.
export default function ErrorState({ title = "Une erreur est survenue", message, onRetry }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brick-soft text-brick">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-7 w-7">
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </svg>
      </span>
      <p className="mt-4 font-display text-lg font-semibold text-ink">{title}</p>
      {message && <p className="mt-1 max-w-sm text-sm text-slate2/60">{message}</p>}
      {onRetry && (
        <button className="btn-primary mt-5" onClick={onRetry}>Réessayer</button>
      )}
    </div>
  );
}
