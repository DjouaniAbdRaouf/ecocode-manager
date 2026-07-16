// Centered loading state with an animated spinner. Use on any page while its
// initial data is being fetched — replaces bare "Chargement…" text.
export default function Loading({ label = "Chargement…", className = "" }) {
  return (
    <div
      className={`flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center ${className}`}
      role="status"
      aria-live="polite"
    >
      <span
        className="h-9 w-9 animate-spin rounded-full border-[3px] border-mist border-t-jade"
        aria-hidden="true"
      />
      <p className="text-sm text-slate2/60">{label}</p>
    </div>
  );
}
