// IVR call analytics helpers. One CallAttempt per dial; the webhook fills the
// result (DTMF digit → confirmed/cancelled). Signature UI: the pressed key shows
// as a keypad chip, same as StatusBadge.
export const CALL_RESULT = {
  confirmed: { label: "Confirmé", color: "#2D9D78", digit: "1" },
  cancelled: { label: "Annulé", color: "#C0453B", digit: "2" },
  callback:  { label: "Rappel demandé", color: "#D68A2B", digit: "9" },
  no_answer: { label: "Sans réponse", color: "#5B6675", digit: null },
  failed:    { label: "Échec", color: "#8A2E26", digit: null },
};

const ANSWERED = ["confirmed", "cancelled", "callback"];

export function callKpis(attempts) {
  const total = attempts.length;
  const answered = attempts.filter((a) => ANSWERED.includes(a.result));
  const confirmed = attempts.filter((a) => a.result === "confirmed").length;
  const cancelled = attempts.filter((a) => a.result === "cancelled").length;
  const cost = attempts.reduce((a, x) => a + Number(x.cost_da || 0), 0);
  const avgDur = answered.length ? Math.round(answered.reduce((a, x) => a + Number(x.duration_s || 0), 0) / answered.length) : 0;
  return {
    total,
    answerRate: total ? Math.round((answered.length / total) * 100) : 0,
    confirmRate: answered.length ? Math.round((confirmed / answered.length) * 100) : 0,
    confirmed,
    cancelled,
    cost,
    avgDur,
  };
}

export function callOutcomes(attempts) {
  const counts = {};
  attempts.forEach((a) => { counts[a.result] = (counts[a.result] || 0) + 1; });
  return Object.keys(CALL_RESULT)
    .filter((k) => counts[k])
    .map((k) => ({ key: k, label: CALL_RESULT[k].label, value: counts[k], color: CALL_RESULT[k].color }));
}

export function fmtDuration(s) {
  if (!s) return "—";
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
