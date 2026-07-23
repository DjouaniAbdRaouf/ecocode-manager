"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { client } from "@/lib/client";

/**
 * Reusable cascading Wilaya → Commune picker.
 *
 * Props:
 *   wilaya      : current wilaya code (string or "")
 *   commune     : current commune name (string)
 *   onWilaya    : (code: string) => void   — called when the wilaya changes
 *   onCommune   : (name: string) => void   — called when the commune changes
 *   required    : mark both selects as required (default true)
 *   compact     : smaller labels for dense forms (default false)
 *
 * Behavior:
 *   - Wilayas load once on mount (69 rows).
 *   - When the wilaya changes, the matching communes are fetched and the
 *     commune <select> is populated. If the current commune isn't in the new
 *     list, onCommune("") is called so the user picks a valid one.
 *   - The commune list is cached per-wilaya to avoid refetching on toggles.
 *   - Falls back gracefully: if the commune API fails (or returns nothing),
 *     a free-text input is shown so the seller is never blocked.
 */
export default function WilayaCommuneFields({
  wilaya,
  commune,
  onWilaya,
  onCommune,
  required = true,
  compact = false,
}) {
  const [wilayas, setWilayas] = useState([]);
  const [communes, setCommunes] = useState([]);
  const [loadingCommunes, setLoadingCommunes] = useState(false);
  const [useFreeText, setUseFreeText] = useState(false);
  const cache = useRef({});
  const labelCls = compact
    ? "mb-1 block text-xs font-medium text-slate2/60"
    : "mb-1.5 block text-sm font-medium";

  // Load the 69 wilayas once.
  useEffect(() => {
    let alive = true;
    client.core.wilayas()
      .then((res) => { if (alive) setWilayas(res.results ?? res); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Load communes whenever the wilaya changes (cached).
  useEffect(() => {
    if (!wilaya) { setCommunes([]); return; }
    if (cache.current[wilaya]) { setCommunes(cache.current[wilaya]); return; }
    let alive = true;
    setLoadingCommunes(true);
    client.core.communes({ wilaya })
      .then((res) => {
        const list = res.results ?? res;
        if (!alive) return;
        cache.current[wilaya] = list;
        setCommunes(list);
      })
      .catch(() => { if (alive) setCommunes([]); })
      .finally(() => { if (alive) setLoadingCommunes(false); });
    return () => { alive = false; };
  }, [wilaya]);

  // If the selected commune isn't part of the new wilaya's list, clear it so
  // the seller picks a valid one (prevents shipping to the wrong commune).
  useEffect(() => {
    if (!commune || !communes.length) return;
    const match = communes.some((c) => c.name === commune);
    if (!match) onCommune("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communes]);

  const wilayaName = useMemo(
    () => wilayas.find((w) => String(w.code) === String(wilaya))?.name_fr || "",
    [wilayas, wilaya]
  );

  return (
    <>
      <div>
        <label className={labelCls}>Wilaya {required && <span className="text-brick">*</span>}</label>
        <select
          className="input"
          value={wilaya}
          onChange={(e) => onWilaya(e.target.value)}
          required={required}
        >
          <option value="">—</option>
          {wilayas.map((w) => (
            <option key={w.code} value={w.code}>
              {String(w.code).padStart(2, "0")} — {w.name_fr}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelCls}>
          Commune {required && <span className="text-brick">*</span>}
          {!loadingCommunes && communes.length > 0 && !useFreeText && (
            <button
              type="button"
              className="ml-2 text-[11px] font-normal text-slate2/40 underline hover:text-slate2/70"
              onClick={() => setUseFreeText(true)}
            >
              saisie libre
            </button>
          )}
          {useFreeText && (
            <button
              type="button"
              className="ml-2 text-[11px] font-normal text-slate2/40 underline hover:text-slate2/70"
              onClick={() => setUseFreeText(false)}
            >
              choisir dans la liste
            </button>
          )}
        </label>

        {!wilaya ? (
          <select className="input" disabled>
            <option value="">Sélectionnez d'abord une wilaya</option>
          </select>
        ) : useFreeText ? (
          <input
            className="input"
            value={commune}
            placeholder="Nom de la commune"
            onChange={(e) => onCommune(e.target.value)}
            required={required}
          />
        ) : loadingCommunes ? (
          <select className="input" disabled>
            <option value="">Chargement…</option>
          </select>
        ) : communes.length === 0 ? (
          <input
            className="input"
            value={commune}
            placeholder={`Aucune commune pour ${wilayaName || "cette wilaya"} — saisissez le nom`}
            onChange={(e) => onCommune(e.target.value)}
            required={required}
          />
        ) : (
          <select
            className="input"
            value={commune}
            onChange={(e) => onCommune(e.target.value)}
            required={required}
          >
            <option value="">—</option>
            {communes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}{c.post_code ? ` (${c.post_code})` : ""}
              </option>
            ))}
          </select>
        )}
      </div>
    </>
  );
}