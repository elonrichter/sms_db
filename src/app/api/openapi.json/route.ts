import { NextResponse } from "next/server";
import { openApiDocument } from "@/lib/openapi";

export const runtime = "nodejs";

// Serves the machine-readable API spec consumed by /api-docs and any external tooling.
export function GET() {
  return NextResponse.json(openApiDocument);
}
