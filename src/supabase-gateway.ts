const ALLOWED_TABLES = new Set([
  "conversation", "daily_state", "elderly_user", "observation", "person", "public_trends",
]);

const ALLOWED_FUNCTIONS = new Set([
  "archive_family_conversation_context", "create_family_conversation_context",
  "get_mimoria_poc_validation", "ingest_call_result", "ingest_family_context_interactions",
  "ingest_senior_engagement_call_metrics", "list_active_family_conversation_context",
  "list_active_family_conversation_context_for_subject",
  "list_recent_family_conversation_context_responses", "provision_family_person",
  "read_family_care_settings_for_subject", "read_family_settings",
  "reserve_senior_engagement_call", "resolve_family_account", "resolve_family_home_target",
  "link_family_account_by_shared_id",
  "update_family_profile", "update_family_settings",
]);

const ALLOWED_METHODS = new Set(["GET", "POST", "PATCH"]);
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 1_000_000;

export type SupabaseGatewayConfig = {
  supabaseUrl: string;
  supabaseSecretKey: string;
  fetchImpl?: typeof fetch;
};

export class SupabaseGatewayError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
    this.name = "SupabaseGatewayError";
  }
}

function upstreamUrl(config: SupabaseGatewayConfig, requestUrl: string) {
  const incoming = new URL(requestUrl, "http://data-service.local");
  const segments = incoming.pathname.split("/").filter(Boolean);
  if (segments[0] !== "rest" || segments[1] !== "v1") throw new SupabaseGatewayError(404, "not_found");
  const isRpc = segments[2] === "rpc";
  const resource = isRpc ? segments[3] : segments[2];
  if (!resource || segments.length !== (isRpc ? 4 : 3)) throw new SupabaseGatewayError(404, "not_found");
  if (isRpc ? !ALLOWED_FUNCTIONS.has(resource) : !ALLOWED_TABLES.has(resource)) {
    throw new SupabaseGatewayError(403, "resource_not_allowed");
  }
  const base = config.supabaseUrl.endsWith("/") ? config.supabaseUrl : `${config.supabaseUrl}/`;
  const url = new URL(`rest/v1/${isRpc ? "rpc/" : ""}${resource}`, base);
  url.search = incoming.search;
  return url;
}

export async function forwardSupabaseRequest(
  config: SupabaseGatewayConfig,
  input: { method: string; url: string; headers: Record<string, string | string[] | undefined>; body?: unknown },
) {
  if (!config.supabaseUrl || !config.supabaseSecretKey) throw new SupabaseGatewayError(503, "supabase_not_configured");
  if (!ALLOWED_METHODS.has(input.method)) throw new SupabaseGatewayError(405, "method_not_allowed");
  const url = upstreamUrl(config, input.url);
  const body = input.body === undefined ? undefined : JSON.stringify(input.body);
  if (body && Buffer.byteLength(body) > MAX_BODY_BYTES) throw new SupabaseGatewayError(413, "payload_too_large");
  const headerValue = (name: string) => {
    const value = input.headers[name];
    return Array.isArray(value) ? value.join(",") : value;
  };
  const headers: Record<string, string> = {
    Accept: headerValue("accept") ?? "application/json",
    apikey: config.supabaseSecretKey,
    Authorization: `Bearer ${config.supabaseSecretKey}`,
  };
  for (const name of ["content-type", "prefer", "range", "range-unit"]) {
    const value = headerValue(name);
    if (value) headers[name] = value;
  }
  let response: Response;
  try {
    response = await (config.fetchImpl ?? fetch)(url, {
      method: input.method, headers, body, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new SupabaseGatewayError(503, "supabase_unavailable");
  }
  const responseHeaders: Record<string, string> = { "cache-control": "no-store" };
  for (const name of ["content-type", "content-range", "location", "preference-applied"]) {
    const value = response.headers.get(name);
    if (value) responseHeaders[name] = value;
  }
  return { status: response.status, headers: responseHeaders, body: await response.text() };
}
