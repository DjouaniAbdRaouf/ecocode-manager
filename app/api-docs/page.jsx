"use client";
import { useEffect } from "react";

// Standalone Swagger UI for the backend contract. Loads swagger-ui-dist from a
// CDN and renders /openapi.yaml. Runs locally at http://localhost:3000/api-docs.
export default function ApiDocsPage() {
  useEffect(() => {
    const CSS = "https://unpkg.com/swagger-ui-dist@5/swagger-ui.css";
    const JS = "https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js";

    if (!document.querySelector(`link[href="${CSS}"]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = CSS;
      document.head.appendChild(link);
    }

    function init() {
      // eslint-disable-next-line no-undef
      if (window.SwaggerUIBundle) {
        window.SwaggerUIBundle({
          url: "/openapi.yaml",
          dom_id: "#swagger",
          deepLinking: true,
          docExpansion: "list",
          defaultModelsExpandDepth: 0,
          tryItOutEnabled: true,
        });
      }
    }

    if (window.SwaggerUIBundle) init();
    else {
      let s = document.querySelector(`script[src="${JS}"]`);
      if (!s) {
        s = document.createElement("script");
        s.src = JS;
        s.crossOrigin = "anonymous";
        document.body.appendChild(s);
      }
      s.addEventListener("load", init);
    }
  }, []);

  return (
    <div style={{ minHeight: "100vh", background: "#fff" }}>
      <div style={{ background: "#0F3D3E", color: "#fff", padding: "14px 20px", display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ background: "#2D9D78", borderRadius: 8, width: 28, height: 28, display: "grid", placeItems: "center", fontWeight: 700 }}>1</span>
        <strong>MagonShift API — Swagger</strong>
        <span style={{ opacity: 0.6, fontSize: 13 }}>· /openapi.yaml · needs the Django server running to "Try it out"</span>
      </div>
      <div id="swagger" />
      <noscript>Swagger UI needs JavaScript + internet (CDN) to render.</noscript>
    </div>
  );
}
