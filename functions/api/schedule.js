// Cloudflare Pages Function backing the Staff Scheduler with D1.
// Requires a D1 binding named `DB` on the Pages project.
// The shared schedule lives in a single row so every device sees the same data.

const STATE_ID = "default";

const DEFAULT_DATA = {
  staff: [
    { id: "seed-alex", name: "Alex Tan" },
    { id: "seed-priya", name: "Priya Singh" },
    { id: "seed-jordan", name: "Jordan Lee" },
  ],
  assignments: {},
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Token equals the app password. It already lives in the page source, so this
// is not real secrecy — it just keeps the endpoint from being trivially open.
function authorized(request, env) {
  const expected = env.APP_PASSWORD || "1234test!";
  const header = request.headers.get("Authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "");
  return token === expected;
}

async function ensureTable(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS app_state (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL)"
  ).run();
}

export async function onRequestGet({ request, env }) {
  if (!authorized(request, env)) return json({ error: "unauthorized" }, 401);
  await ensureTable(env);
  const row = await env.DB.prepare("SELECT data FROM app_state WHERE id = ?")
    .bind(STATE_ID)
    .first();
  if (!row) return json(DEFAULT_DATA);
  try {
    return json(JSON.parse(row.data));
  } catch (_) {
    return json(DEFAULT_DATA);
  }
}

export async function onRequestPut({ request, env }) {
  if (!authorized(request, env)) return json({ error: "unauthorized" }, 401);
  await ensureTable(env);

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return json({ error: "invalid JSON" }, 400);
  }

  const data = {
    staff: Array.isArray(body.staff) ? body.staff : [],
    assignments:
      body.assignments && typeof body.assignments === "object" ? body.assignments : {},
  };

  await env.DB.prepare(
    "INSERT INTO app_state (id, data, updated_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at"
  )
    .bind(STATE_ID, JSON.stringify(data), new Date().toISOString())
    .run();

  return json({ ok: true });
}
