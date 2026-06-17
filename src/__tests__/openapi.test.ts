import { describe, it, expect } from "vitest";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { openApiDocument } from "@/lib/openapi";

describe("openApiDocument", () => {
  it("is a valid-shaped OpenAPI 3.0 document", () => {
    expect(openApiDocument.openapi.startsWith("3.0")).toBe(true);
    expect(openApiDocument.info.title).toBeTruthy();
    expect(openApiDocument.info.version).toBeTruthy();
    expect(Object.keys(openApiDocument.paths).length).toBeGreaterThan(10);
  });

  it("references only schemas that are defined", () => {
    const defined = new Set(Object.keys(openApiDocument.components.schemas));
    const refs = JSON.stringify(openApiDocument).match(/#\/components\/schemas\/(\w+)/g) ?? [];
    for (const ref of refs) {
      const name = ref.split("/").pop()!;
      expect(defined.has(name)).toBe(true);
    }
  });
});

// Guard: every app route (route.ts under src/app/api and the public /v1 ingest)
// must be documented in the OpenAPI spec, so the docs can never silently drift.
describe("API route coverage", () => {
  const APP_DIR = path.resolve(process.cwd(), "src", "app");

  function findRouteDirs(dir: string, base = ""): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (!statSync(full).isDirectory()) {
        if (entry === "route.ts") out.push(base || "/");
        continue;
      }
      out.push(...findRouteDirs(full, `${base}/${entry}`));
    }
    return out;
  }

  // Convert a filesystem route path to its OpenAPI path key.
  function toApiPath(routeDir: string): string {
    return routeDir
      .replace(/^\/api\/openapi\.json$/, "/api/openapi.json")
      .replace(/\[(\w+)\]/g, "{$1}");
  }

  it("documents every HTTP route", () => {
    const documented = new Set(Object.keys(openApiDocument.paths));
    const routeDirs = findRouteDirs(APP_DIR);

    const missing: string[] = [];
    for (const dir of routeDirs) {
      // Ingest lives at /api/v1/subscriptions on disk but is documented as /v1/subscriptions.
      const apiPath = toApiPath(dir).replace(/^\/api\/v1\//, "/v1/");
      if (!documented.has(apiPath)) missing.push(`${dir} -> ${apiPath}`);
    }
    expect(missing).toEqual([]);
  });
});
