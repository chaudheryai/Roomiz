// Serves the Roomiz site for the browser tests, plus a fake Supabase.
//
//   /demo/...      the site exactly as it is in the repo (config.js empty)
//   /live/...      the same site, but config.js points at the fake Supabase
//   /supabase/...  a tiny stand-in for Supabase's REST and Auth APIs that
//                  records every request so tests can check what was sent

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

export const FAKE_KEY = "test-publishable-key";
export const STAFF_EMAIL = "staff@example.com";
export const STAFF_PASSWORD = "correct-password";
const STAFF_TOKEN = "fake-staff-jwt";

const CONTENT_TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json"
};

function emptyDatabase() {
  return { signups: [], profiles: [], intro_requests: [], package_interest: [], outside_candidates: [], staff: [{ user_id: "staff-1" }] };
}

export async function startServer() {
  const supabase = {
    requests: [],          // every request the site sent to the fake Supabase
    db: emptyDatabase(),
    failNextInsert: null,  // set to a table name to make its next insert fail
    reset() { this.requests = []; this.db = emptyDatabase(); this.failNextInsert = null; },
    // The requests sent to one table, e.g. supabase.sent("signups", "POST")
    sent(table, method) {
      return this.requests.filter((r) => r.table === table && (!method || r.method === method));
    }
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const body = await readBody(req);

    if (url.pathname.startsWith("/supabase/")) return handleSupabase(supabase, req, url, body, res);

    const [, mode, ...rest] = url.pathname.split("/");
    const file = rest.join("/") || "index.html";
    if (mode === "live" && file === "config.js") {
      const base = `http://localhost:${server.address().port}/supabase`;
      return send(res, 200, `window.ROOMIZ_BACKEND = { url: "${base}", anonKey: "${FAKE_KEY}" };`, ".js");
    }
    const path = normalize(join(SITE_ROOT, file));
    if (!path.startsWith(SITE_ROOT)) return send(res, 403, "");
    try { send(res, 200, await readFile(path), extname(path)); }
    catch { send(res, 404, "Not found"); }
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://localhost:${server.address().port}`;
  return {
    demoUrl: (page = "index.html") => `${origin}/demo/${page}`,
    liveUrl: (page = "index.html") => `${origin}/live/${page}`,
    supabase,
    close: () => new Promise((r) => server.close(r))
  };
}

function handleSupabase(supabase, req, url, body, res) {
  const record = {
    method: req.method,
    path: url.pathname.replace("/supabase", "") + url.search,
    table: url.pathname.split("/").pop(),
    apikey: req.headers.apikey,
    authorization: req.headers.authorization || null,
    prefer: req.headers.prefer || null,
    body: body ? JSON.parse(body) : null
  };
  supabase.requests.push(record);

  // Staff sign-in
  if (url.pathname === "/supabase/auth/v1/token") {
    const { email, password } = record.body || {};
    if (email !== STAFF_EMAIL || password !== STAFF_PASSWORD) {
      return sendJson(res, 400, { error_description: "Invalid login credentials" });
    }
    return sendJson(res, 200, { access_token: STAFF_TOKEN, refresh_token: "refresh", expires_in: 3600, user: { email } });
  }

  const rows = supabase.db[record.table];
  if (!rows) return sendJson(res, 404, { message: "No such table" });
  const isStaff = record.authorization === "Bearer " + STAFF_TOKEN;

  if (req.method === "POST") {
    if (supabase.failNextInsert === record.table) {
      supabase.failNextInsert = null;
      return sendJson(res, 500, { message: "Simulated server error" });
    }
    const row = { id: `${record.table}-${rows.length + 1}`, created_at: new Date().toISOString(), status: "new", ...record.body };
    rows.push(row);
    return record.prefer === "return=representation" ? sendJson(res, 201, [row]) : send(res, 201, "");
  }
  // Like the real database: without a staff token, reads return nothing.
  if (req.method === "GET") return sendJson(res, 200, isStaff ? rows : []);
  if (req.method === "PATCH" && isStaff) {
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    Object.assign(rows.find((r) => r.id === id) || {}, record.body);
    return send(res, 204, "");
  }
  return sendJson(res, 401, { message: "Not allowed" });
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; });
    req.on("end", () => resolve(data));
  });
}

function send(res, status, body, ext = "") {
  res.writeHead(status, { "Content-Type": CONTENT_TYPES[ext] || "text/plain", "Cache-Control": "no-store" });
  res.end(body);
}

function sendJson(res, status, data) {
  send(res, status, JSON.stringify(data), ".json");
}
