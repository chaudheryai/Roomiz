// Roomiz backend connector (prototype).
// Talks to Supabase's REST API with plain fetch(), so the site stays
// zero-dependency. When config.js is empty, every call is a no-op and the
// site runs as the browser-only demo.
(() => {
  const cfg = window.ROOMIZ_BACKEND || {};
  const url = String(cfg.url || "").replace(/\/+$/, "");
  const key = String(cfg.anonKey || "");
  const enabled = Boolean(url && key);
  const CLIENT_KEY = "roomiz-client-id";
  const SESSION_KEY = "roomiz-staff-session";

  // A random id this browser keeps, so one visitor's rows can be grouped.
  function clientId() {
    let id = localStorage.getItem(CLIENT_KEY);
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID()
        : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
      localStorage.setItem(CLIENT_KEY, id);
    }
    return id;
  }

  /* ---------- Staff session (Supabase Auth, email + password) ---------- */
  const getSession = () => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; } };
  const setSession = (s) => s ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)) : sessionStorage.removeItem(SESSION_KEY);

  async function auth(grant, body) {
    const res = await fetch(url + "/auth/v1/token?grant_type=" + grant, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error_description || data.msg || data.message || "Sign-in failed");
    const session = { access: data.access_token, refresh: data.refresh_token, email: data.user?.email, expires: Date.now() + (data.expires_in - 60) * 1000 };
    setSession(session);
    return session;
  }

  async function token() {
    const s = getSession();
    if (!s) return null;
    if (Date.now() < s.expires) return s.access;
    try { return (await auth("refresh_token", { refresh_token: s.refresh })).access; }
    catch { setSession(null); return null; }
  }

  /* ---------- REST calls ---------- */
  async function request(path, { method = "GET", body, prefer, asStaff = false } = {}) {
    if (!enabled) throw new Error("Backend not configured");
    const headers = { apikey: key, "Content-Type": "application/json" };
    if (asStaff) {
      const t = await token();
      if (!t) throw new Error("Please sign in again");
      headers.Authorization = "Bearer " + t;
    }
    if (prefer) headers.Prefer = prefer;
    const res = await fetch(url + "/rest/v1/" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Request failed (" + res.status + ")");
    }
    return res.status === 204 || prefer === "return=minimal" ? null : res.json();
  }

  // Public inserts: the database only allows adding rows, never reading them.
  const add = (table, row) => request(table, { method: "POST", body: { client_id: clientId(), ...row }, prefer: "return=minimal" });

  window.RoomizBackend = {
    enabled,
    clientId,

    // Customer-facing
    signup: (s) => add("signups", {
      full_name: s.name, email: s.email, school: s.school || null, move_in_term: s.term || null,
      interested_in: s.interestedIn || null, consent: s.consent === true, consent_text: s.consentText
    }),
    saveProfile: (p) => add("profiles", {
      housing: p.housing, sleep: p.sleep, clean: Number(p.clean), noise: Number(p.noise),
      study: p.study, guests: p.guests,
      budget: p.housing === "apartment" && p.budget ? Number(p.budget) : null,
      priorities: p.priority || []
    }),
    requestIntro: (candidateRef, candidateName) => add("intro_requests", { candidate_ref: candidateRef, candidate_name: candidateName || null }),
    packageInterest: (pkg) => add("package_interest", { package: pkg }),

    // Staff
    staff: {
      signIn: (email, password) => auth("password", { email, password }),
      signOut: () => setSession(null),
      session: getSession,
      list: (table, query = "order=created_at.desc&limit=500") => request(table + "?select=*&" + query, { asStaff: true }),
      update: (table, id, changes) => request(table + "?id=eq." + encodeURIComponent(id), { method: "PATCH", body: changes, prefer: "return=minimal", asStaff: true }),
      insert: (table, row) => request(table, { method: "POST", body: row, prefer: "return=representation", asStaff: true }),
      remove: (table, id) => request(table + "?id=eq." + encodeURIComponent(id), { method: "DELETE", prefer: "return=minimal", asStaff: true })
    }
  };
})();
