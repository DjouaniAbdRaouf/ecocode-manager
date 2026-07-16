import { STATUS } from "@/lib/status";

// Signature element: statuses that came from the IVR show the keypad digit
// the customer pressed (1 = confirmée, 2 = annulée) as a small "key".
export default function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, cls: "bg-mist text-slate2", key: null };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${s.cls}`}>
      {s.key && (
        <span className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border border-current font-display text-[10px] font-bold leading-none">
          {s.key}
        </span>
      )}
      {s.label}
    </span>
  );
}
