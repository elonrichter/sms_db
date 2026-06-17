// ============================================================================
// OpenAPI 3.0 description of every HTTP route. This is the SINGLE SOURCE OF
// TRUTH for the API surface and is served at /api/openapi.json and rendered at
// /api-docs. Rule (see CODING_GUIDELINES.md): every new/changed route MUST be
// reflected here in the same change, and the openapi.test.ts guard enforces that
// the documented path set stays in sync.
// ============================================================================

const errorResponse = {
  description: "Error",
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/Error" },
    },
  },
};

const json = (schemaRef: string) => ({
  "application/json": { schema: { $ref: schemaRef } },
});

export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Aggregator & Admin API",
    version: "1.0.0",
    description:
      "Opt-in ingest (token auth) + internal admin API (session auth). See ARCHITECTURE.md for the data model and CODING_GUIDELINES.md for conventions.",
  },
  servers: [{ url: "/", description: "This deployment" }],
  tags: [
    { name: "Ingest", description: "Public, token-authenticated opt-in ingest" },
    { name: "Auth", description: "Admin session auth" },
    { name: "Users", description: "Super-admin user management" },
    { name: "Brands", description: "Brand registry" },
    { name: "Tokens", description: "Super-admin per-brand API tokens" },
    { name: "Subscribers", description: "Subscriber list + export" },
    { name: "Status Update", description: "Update-only status tool" },
    { name: "Meta", description: "Specification" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", description: "Per-brand API token (tok_live_…)" },
      sessionCookie: { type: "apiKey", in: "cookie", name: "sms_admin_session" },
    },
    schemas: {
      Error: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          error: {
            type: "object",
            properties: { code: { type: "string" }, message: { type: "string" } },
          },
        },
      },
      IngestRequest: {
        type: "object",
        required: ["phone_e164", "consent_marketing"],
        properties: {
          phone_e164: { type: "string", example: "+15551234567" },
          first_name: { type: "string", nullable: true },
          last_name: { type: "string", nullable: true },
          country: { type: "string", example: "US", nullable: true },
          consent_terms: { type: "boolean", nullable: true },
          consent_marketing: { type: "boolean", description: "Must be true (422 otherwise)" },
          consent_text_version: { type: "string", nullable: true },
          consent_text_snapshot: { type: "string", nullable: true },
          form_url: { type: "string", format: "uri", nullable: true },
          brand_slug: { type: "string", nullable: true, description: "Advisory only; brand is derived from the token" },
        },
      },
      IngestResponse: {
        type: "object",
        properties: {
          success: { type: "boolean" },
          subscriber_id: { type: "string", format: "uuid" },
          status: { type: "string", enum: ["opted_in", "opted_out", "pending", "cleaned"] },
          duplicate: { type: "boolean" },
          re_optin: { type: "boolean" },
        },
      },
      LoginRequest: {
        type: "object",
        required: ["nickname", "password"],
        properties: { nickname: { type: "string" }, password: { type: "string" } },
      },
      User: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          nickname: { type: "string" },
          role: { type: "string", enum: ["super_admin", "user"] },
          is_active: { type: "boolean" },
          created_at: { type: "string", format: "date-time" },
          last_login_at: { type: "string", format: "date-time", nullable: true },
        },
      },
      Brand: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          slug: { type: "string" },
          name: { type: "string" },
          is_active: { type: "boolean" },
        },
      },
      StatusUpdateRequest: {
        type: "object",
        required: ["target_status", "source"],
        properties: {
          target_status: { type: "string", enum: ["opted_out", "cleaned", "opted_in", "pending"] },
          source: { type: "string", enum: ["manual_update", "feedback_import", "double_opt_in", "web_form"] },
          brand_id: { type: "string", format: "uuid", nullable: true },
          numbers: { type: "string", description: "Newline/comma separated paste box" },
          numbers_list: { type: "array", items: { type: "string" }, description: "File lines" },
        },
      },
    },
  },
  paths: {
    "/v1/subscriptions": {
      post: {
        tags: ["Ingest"],
        summary: "Ingest an opt-in (brand derived from token)",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "Idempotency-Key", in: "header", required: false, schema: { type: "string" } },
        ],
        requestBody: { required: true, content: json("#/components/schemas/IngestRequest") },
        responses: {
          "200": { description: "Recorded", content: json("#/components/schemas/IngestResponse") },
          "401": errorResponse,
          "422": errorResponse,
          "429": errorResponse,
          "500": errorResponse,
        },
      },
    },
    "/api/admin/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Log in (nickname + password); sets session cookie",
        requestBody: { required: true, content: json("#/components/schemas/LoginRequest") },
        responses: { "200": { description: "Logged in" }, "401": errorResponse, "422": errorResponse },
      },
    },
    "/api/admin/auth/logout": {
      post: { tags: ["Auth"], summary: "Log out", responses: { "200": { description: "Logged out" } } },
    },
    "/api/admin/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Current session user",
        security: [{ sessionCookie: [] }],
        responses: { "200": { description: "User", content: json("#/components/schemas/User") }, "401": errorResponse },
      },
    },
    "/api/admin/bootstrap": {
      post: {
        tags: ["Auth"],
        summary: "One-time first super-admin (header x-bootstrap-secret; only while zero users exist)",
        responses: { "200": { description: "Created (password shown once)" }, "401": errorResponse, "409": errorResponse },
      },
    },
    "/api/admin/users": {
      get: {
        tags: ["Users"],
        summary: "List users",
        security: [{ sessionCookie: [] }],
        responses: { "200": { description: "Users" }, "403": errorResponse },
      },
      post: {
        tags: ["Users"],
        summary: "Create user (generated password shown once)",
        security: [{ sessionCookie: [] }],
        responses: { "200": { description: "Created" }, "403": errorResponse, "409": errorResponse },
      },
    },
    "/api/admin/users/{id}": {
      patch: {
        tags: ["Users"],
        summary: "Disable/enable or reset password",
        security: [{ sessionCookie: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: { "200": { description: "Updated" }, "400": errorResponse, "403": errorResponse, "404": errorResponse },
      },
    },
    "/api/admin/brands": {
      get: {
        tags: ["Brands"],
        summary: "List brands",
        security: [{ sessionCookie: [] }],
        responses: { "200": { description: "Brands" }, "401": errorResponse },
      },
      post: {
        tags: ["Brands"],
        summary: "Create brand (super-admin)",
        security: [{ sessionCookie: [] }],
        responses: { "200": { description: "Created" }, "403": errorResponse, "409": errorResponse },
      },
    },
    "/api/admin/tokens": {
      get: {
        tags: ["Tokens"],
        summary: "List brand tokens",
        security: [{ sessionCookie: [] }],
        responses: { "200": { description: "Tokens" }, "403": errorResponse },
      },
      post: {
        tags: ["Tokens"],
        summary: "Create brand token (plaintext shown once)",
        security: [{ sessionCookie: [] }],
        responses: { "200": { description: "Created" }, "403": errorResponse, "404": errorResponse },
      },
    },
    "/api/admin/tokens/{id}": {
      patch: {
        tags: ["Tokens"],
        summary: "Revoke / reactivate a token",
        security: [{ sessionCookie: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: { "200": { description: "Updated" }, "403": errorResponse, "404": errorResponse },
      },
      delete: {
        tags: ["Tokens"],
        summary: "Revoke a token",
        security: [{ sessionCookie: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: { "200": { description: "Revoked" }, "403": errorResponse },
      },
    },
    "/api/admin/subscribers": {
      get: {
        tags: ["Subscribers"],
        summary: "List subscribers (filters, sort, pagination)",
        security: [{ sessionCookie: [] }],
        parameters: [
          { name: "status", in: "query", schema: { type: "string" }, description: "Repeatable or comma-separated" },
          { name: "brand_id", in: "query", schema: { type: "string", format: "uuid" } },
          { name: "phone", in: "query", schema: { type: "string" } },
          { name: "sort", in: "query", schema: { type: "string", enum: ["created_at", "status_updated_at"] } },
          { name: "dir", in: "query", schema: { type: "string", enum: ["asc", "desc"] } },
          { name: "limit", in: "query", schema: { type: "integer", default: 100 } },
          { name: "cursor", in: "query", schema: { type: "string" }, description: "Offset for the next page" },
        ],
        responses: { "200": { description: "Page of subscribers + total + next_cursor" }, "401": errorResponse },
      },
    },
    "/api/admin/subscribers/export": {
      get: {
        tags: ["Subscribers"],
        summary: "Stream a CSV of the filtered subscribers",
        security: [{ sessionCookie: [] }],
        responses: {
          "200": { description: "CSV stream", content: { "text/csv": { schema: { type: "string" } } } },
          "401": errorResponse,
        },
      },
    },
    "/api/admin/status-update/preview": {
      post: {
        tags: ["Status Update"],
        summary: "Dry-run: how many input numbers exist / will be skipped",
        security: [{ sessionCookie: [] }],
        requestBody: { required: true, content: json("#/components/schemas/StatusUpdateRequest") },
        responses: { "200": { description: "Counts + samples" }, "401": errorResponse, "422": errorResponse },
      },
    },
    "/api/admin/status-update/commit": {
      post: {
        tags: ["Status Update"],
        summary: "Apply status changes to existing numbers (never inserts)",
        security: [{ sessionCookie: [] }],
        requestBody: { required: true, content: json("#/components/schemas/StatusUpdateRequest") },
        responses: { "200": { description: "Matched / excluded + batch id" }, "401": errorResponse, "422": errorResponse },
      },
    },
    "/api/openapi.json": {
      get: { tags: ["Meta"], summary: "This OpenAPI document", responses: { "200": { description: "OpenAPI 3.0 JSON" } } },
    },
    "/api/health": {
      get: {
        tags: ["Meta"],
        summary: "Connectivity probe (can this deployment reach Supabase?)",
        responses: { "200": { description: "{ db_ok, host, user_count } or { db_ok:false, … }" } },
      },
    },
  },
} as const;

export type OpenApiDocument = typeof openApiDocument;
