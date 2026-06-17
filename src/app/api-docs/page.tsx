"use client";

import { useEffect } from "react";

// Swagger UI rendered from the swagger-ui-dist CDN against /api/openapi.json. The
// relaxed CSP that allows unpkg is scoped to this one route in next.config.ts.
export default function ApiDocsPage() {
  useEffect(() => {
    const CSS = "https://unpkg.com/swagger-ui-dist@5/swagger-ui.css";
    const JS = "https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js";

    if (!document.getElementById("swagger-ui-css")) {
      const link = document.createElement("link");
      link.id = "swagger-ui-css";
      link.rel = "stylesheet";
      link.href = CSS;
      document.head.appendChild(link);
    }

    function render() {
      const w = window as unknown as {
        SwaggerUIBundle?: (opts: Record<string, unknown>) => void;
      };
      if (w.SwaggerUIBundle) {
        w.SwaggerUIBundle({ url: "/api/openapi.json", dom_id: "#swagger-ui", deepLinking: true });
      }
    }

    const existing = document.getElementById("swagger-ui-bundle") as HTMLScriptElement | null;
    if (existing) {
      render();
    } else {
      const script = document.createElement("script");
      script.id = "swagger-ui-bundle";
      script.src = JS;
      script.crossOrigin = "anonymous";
      script.onload = render;
      document.body.appendChild(script);
    }
  }, []);

  return (
    <main className="mx-auto max-w-6xl p-4">
      <div id="swagger-ui" />
    </main>
  );
}
