export default function StatCard({ label, value, sub, tone = "ink" }) {
  const tones = { ink: "text-ink", jade: "text-jade", amber: "text-amber", brick: "text-brick" };
  return (
    <div className="card p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-slate2/60">{label}</p>
      <p className={`mt-2 font-display text-2xl font-bold ${tones[tone]}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate2/60">{sub}</p>}
    </div>
  );
}
