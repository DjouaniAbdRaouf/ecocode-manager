"use client";
import { useEffect, useRef, useState } from "react";

// Records the per-product IVR confirmation clip in-browser (MediaRecorder),
// with live timer, playback, and re-record. Also accepts an audio file upload.
// Rule from the spec: the clip says shop + product name only — never price/qty.
export default function RecordClip({ product, existingUrl, onSave, onClose }) {
  const [status, setStatus] = useState("idle"); // idle | recording | recorded
  const [seconds, setSeconds] = useState(0);
  const [url, setUrl] = useState(existingUrl || null);
  const [error, setError] = useState("");

  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  // A brand-new blob URL we created here — revoke it if the user discards it.
  const createdUrlRef = useRef(null);
  // The underlying audio Blob/File — the live API uploads this (multipart).
  const blobRef = useRef(null);

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (createdUrlRef.current) URL.revokeObjectURL(createdUrlRef.current);
    };
  }, []);

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("L'enregistrement audio n'est pas disponible sur ce navigateur.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        blobRef.current = blob;
        const newUrl = URL.createObjectURL(blob);
        createdUrlRef.current = newUrl;
        setUrl(newUrl);
        setStatus("recorded");
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      recorderRef.current = rec;
      setSeconds(0);
      setStatus("recording");
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError("Micro refusé. Autorisez l'accès au microphone puis réessayez.");
    }
  }

  function stop() {
    clearInterval(timerRef.current);
    recorderRef.current?.state !== "inactive" && recorderRef.current?.stop();
  }

  function reset() {
    if (createdUrlRef.current) {
      URL.revokeObjectURL(createdUrlRef.current);
      createdUrlRef.current = null;
    }
    setUrl(existingUrl || null);
    setSeconds(0);
    setStatus("idle");
  }

  function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setError("Choisissez un fichier audio (mp3, wav, m4a…).");
      return;
    }
    setError("");
    blobRef.current = file;
    const fileUrl = URL.createObjectURL(file);
    createdUrlRef.current = fileUrl;
    setUrl(fileUrl);
    setStatus("recorded");
  }

  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  // Keep whatever URL we hand back so cleanup doesn't revoke a saved clip.
  const save = () => {
    createdUrlRef.current = null;
    onSave(url, blobRef.current);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg bg-amber-soft px-3.5 py-2.5 text-xs text-amber">
        <strong>Astuce script :</strong> dites seulement la boutique et le nom du produit —
        « Bonjour, ici Trend Fashion pour votre commande de {product?.name || "…"}.
        Appuyez sur 1 pour confirmer, 2 pour annuler. » Jamais le prix ni la quantité.
      </div>

      {/* Recorder */}
      <div className="flex flex-col items-center gap-3 rounded-xl border border-mist bg-paper py-6">
        <div
          className={`flex h-16 w-16 items-center justify-center rounded-full ${
            status === "recording" ? "animate-pulse bg-brick-soft text-brick" : "bg-jade-soft text-jade"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-7 w-7">
            <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3zM19 10v2a7 7 0 01-14 0v-2M12 19v4" />
          </svg>
        </div>
        <p className="font-display text-2xl font-bold tabular-nums text-ink">{mmss}</p>

        {status !== "recording" ? (
          <button type="button" onClick={start} className="btn-primary">
            {status === "recorded" ? "Réenregistrer" : "Démarrer l'enregistrement"}
          </button>
        ) : (
          <button type="button" onClick={stop} className="btn-primary bg-brick hover:bg-brick">
            ■ Arrêter
          </button>
        )}

        <label className="cursor-pointer text-xs font-medium text-jade hover:underline">
          ou importer un fichier audio
          <input type="file" accept="audio/*" className="hidden" onChange={onFile} />
        </label>
      </div>

      {url && status !== "recording" && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate2/60">Écouter le clip</p>
          <audio controls src={url} className="w-full" />
        </div>
      )}

      {error && <p className="text-xs text-brick">{error}</p>}

      <div className="flex justify-end gap-2 border-t border-mist pt-4">
        {status === "recorded" && (
          <button type="button" onClick={reset} className="btn-ghost">
            Annuler
          </button>
        )}
        <button type="button" onClick={onClose} className="btn-ghost">
          Fermer
        </button>
        <button type="button" onClick={save} disabled={!url} className="btn-primary">
          Enregistrer le clip
        </button>
      </div>
    </div>
  );
}
