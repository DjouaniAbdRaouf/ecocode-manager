"use client";

import { useState, useRef } from "react";
import { API_BASE } from "@/lib/data-source";
import { getToken, getShopId } from "@/lib/http";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Reusable image/file uploader.
 *
 * Uploads go through the Django backend (`POST /api/v1/uploads/`), which
 * streams the file to Backblaze B2 and returns a public URL. The browser
 * only ever talks to the backend — no B2 credentials leak to the client,
 * and the JWT auth header applies automatically.
 *
 * Usage:
 *   <ImageUpload
 *     label="Product image"
 *     folder="products"           // B2 key prefix
 *     value={form.image_url}      // current B2 URL (or "")
 *     onChange={(url, meta) => setForm({ ...form, image_url: url })}
 *   />
 */
export default function ImageUpload({
  label = "Image",
  folder = "uploads",
  value = "",
  onChange,
  accept = "image/*",
  hint = "JPG, PNG or WebP — max 5MB",
  className = "",
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  async function handleFiles(files) {
    const file = files?.[0];
    if (!file) return;
    setError("");

    if (file.size > MAX_BYTES) {
      setError(`File too large (max ${MAX_BYTES / 1024 / 1024}MB)`);
      return;
    }
    if (accept.includes("image") && !file.type.startsWith("image/")) {
      setError("Please choose an image file");
      return;
    }

    setBusy(true);
    setProgress(0);

    // Use XMLHttpRequest so we get upload progress (fetch() can't yet).
    const xhr = new XMLHttpRequest();
    const url = `${API_BASE}/uploads/`;

    try {
      const result = await new Promise((resolve, reject) => {
        xhr.open("POST", url);

        // Attach auth + shop headers the same way lib/http.js does.
        const token = getToken();
        if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        const shopId = getShopId();
        if (shopId) xhr.setRequestHeader("X-Shop-Id", shopId);

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setProgress(e.loaded / e.total);
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch {
              reject(new Error("Invalid response from server"));
            }
          } else if (xhr.status === 401) {
            reject(new Error("Session expired. Please log in again."));
          } else if (xhr.status === 413) {
            reject(new Error("File too large (server rejected)."));
          } else {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error("Network error during upload"));

        const fd = new FormData();
        fd.append("file", file);
        fd.append("folder", folder);
        xhr.send(fd);
      });

      onChange?.(result.url, { path: result.path, contentType: result.content_type, size: file.size });
    } catch (e) {
      setError(e.message || "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      )}

      <div className="flex items-start gap-4">
        {/* Preview / drop zone */}
        <div
          onClick={() => inputRef.current?.click()}
          className="relative w-24 h-24 shrink-0 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center cursor-pointer overflow-hidden hover:border-emerald-400"
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="text-2xl text-slate-300">＋</span>
          )}

          {busy && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
            disabled={busy}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              {value ? "Change" : "Upload"}
            </button>
            {value && !busy && (
              <button
                type="button"
                onClick={() => onChange?.("", {})}
                className="px-2 py-1.5 text-sm text-red-600 hover:underline"
              >
                Remove
              </button>
            )}
          </div>

          {busy && (
            <div className="mt-2 h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          )}

          {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
          {!error && !busy && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
        </div>
      </div>
    </div>
  );
}