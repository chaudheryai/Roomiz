// Roomiz staff page: sign in, read customer submissions, update statuses.
// Every read and write is checked by the database (row-level security),
// so this page shows nothing to anyone who isn't in the staff table.
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const api = window.RoomizBackend;
  const safe = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const when = (iso) => iso ? new Date(iso).toLocaleString() : "";
  const show = (el, on) => el.classList.toggle("hidden", !on);

  // What each tab shows. status: the values staff can pick from.
  const TABLES = {
    signups: {
      title: "Early access sign-ups",
      status: ["new", "contacted", "customer", "not_interested"],
      cols: [["full_name", "Name"], ["email", "Email"], ["school", "School"], ["move_in_term", "Move-in"], ["interested_in", "Interested in"], ["created_at", "Signed up", when]],
      notes: true
    },
    intro_requests: {
      title: "Intro requests",
      status: ["pending", "reviewed", "introduced", "declined"],
      cols: [["candidate_name", "Candidate"], ["candidate_ref", "Candidate id"], ["client_id", "Visitor", v => String(v).slice(0, 8)], ["created_at", "Requested", when]]
    },
    package_interest: {
      title: "Package interest",
      status: ["new", "contacted", "paid", "declined"],
      cols: [["package", "Package"], ["client_id", "Visitor", v => String(v).slice(0, 8)], ["created_at", "When", when]]
    },
    profiles: {
      title: "Questionnaires",
      cols: [["housing", "Housing"], ["sleep", "Bedtime"], ["clean", "Clean"], ["noise", "Noise"], ["study", "Study"], ["guests", "Guests"], ["budget", "Max rent"], ["priorities", "Priorities", v => (v || []).join(", ")], ["client_id", "Visitor", v => String(v).slice(0, 8)], ["created_at", "When", when]]
    },
    outside_candidates: {
      title: "Found elsewhere (internal)",
      field: "contact_status",
      status: ["not_contacted", "reached_out", "responded", "joined", "not_interested"],
      cols: [["handle", "Name or handle"], ["source", "Source"], ["link", "Link", v => v ? '<a href="' + safe(v) + '" target="_blank" rel="noopener noreferrer">open</a>' : "", true], ["info_basis", "Info"], ["school", "School"], ["housing", "Housing"], ["budget", "Max rent"], ["notes", "Notes"], ["found_on", "Found"]]
    }
  };
  let current = "signups";

  function setStatus(msg) { $("#staff-status").textContent = msg; }

  async function load() {
    const cfg = TABLES[current];
    show($("#outside-new"), current === "outside_candidates");
    setStatus("Loading " + cfg.title.toLowerCase() + "…");
    let rows;
    try { rows = await api.staff.list(current); }
    catch (err) {
      setStatus(err.message);
      if (/sign in/i.test(err.message)) start();
      return;
    }
    setStatus(rows.length + " " + cfg.title.toLowerCase() + (rows.length === 500 ? " (showing the newest 500)" : ""));
    const field = cfg.field || "status";
    const head = cfg.cols.map(c => "<th>" + safe(c[1]) + "</th>").join("") + (cfg.status ? "<th>Status</th>" : "") + (cfg.notes ? "<th>Notes</th>" : "");
    const body = rows.map(r => "<tr>" + cfg.cols.map(([k, , fmt, html]) => {
      const v = fmt ? fmt(r[k]) : r[k];
      return "<td>" + (html ? v : safe(v)) + "</td>";
    }).join("") +
      (cfg.status ? '<td><select class="staff-select" data-id="' + safe(r.id) + '" data-field="' + field + '">' + cfg.status.map(s => '<option value="' + s + '"' + (r[field] === s ? " selected" : "") + ">" + s.replace(/_/g, " ") + "</option>").join("") + "</select></td>" : "") +
      (cfg.notes ? '<td><input class="staff-notes" data-id="' + safe(r.id) + '" maxlength="2000" value="' + safe(r.staff_notes) + '" /></td>' : "") +
      "</tr>").join("");
    $("#staff-list").innerHTML = rows.length
      ? '<div class="staff-table-wrap"><table class="staff-table"><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table></div>"
      : '<p class="staff-empty">Nothing here yet.</p>';
    $$(".staff-select").forEach(sel => sel.addEventListener("change", () => update(sel.dataset.id, { [sel.dataset.field]: sel.value })));
    $$(".staff-notes").forEach(inp => inp.addEventListener("change", () => update(inp.dataset.id, { staff_notes: inp.value || null })));
  }

  async function update(id, changes) {
    try { await api.staff.update(current, id, changes); setStatus("Saved."); }
    catch (err) { setStatus("Couldn't save: " + err.message); }
  }

  $$(".staff-tab").forEach(tab => tab.addEventListener("click", () => {
    current = tab.dataset.table;
    $$(".staff-tab").forEach(t => t.classList.toggle("active", t === tab));
    load();
  }));
  $("#staff-refresh").addEventListener("click", load);

  $("#outside-new").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget, note = $("#outside-note");
    const row = Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, String(v).trim() || null]));
    if (!row.handle) { note.textContent = "Add a name or handle."; return; }
    if (!row.info_basis) { note.textContent = "Say where the info came from: only public posts or info given to us can be stored."; return; }
    if (row.link && !/^https?:\/\//i.test(row.link)) { note.textContent = "The link must start with http:// or https://"; return; }
    if (row.budget) row.budget = Number(row.budget);
    note.textContent = "";
    try { await api.staff.insert("outside_candidates", row); form.reset(); load(); }
    catch (err) { note.textContent = "Couldn't save: " + err.message; }
  });

  $("#staff-login").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget, data = new FormData(form), note = $("#staff-login-note");
    note.textContent = "Signing in…";
    try { await api.staff.signIn(String(data.get("email")).trim(), String(data.get("password"))); note.textContent = ""; form.reset(); start(); }
    catch (err) { note.textContent = err.message; }
  });

  $("#staff-signout").addEventListener("click", () => { api.staff.signOut(); start(); });

  function start() {
    if (!api || !api.enabled) { show($("#staff-offline"), true); return; }
    const session = api.staff.session();
    show($("#staff-login"), !session);
    show($("#staff-app"), Boolean(session));
    show($("#staff-signout"), Boolean(session));
    $("#staff-who").textContent = session ? "Signed in as " + session.email : "";
    if (session) checkStaffThenLoad();
  }

  // A signed-in account that isn't in the staff table would just see empty
  // lists (the database hides every row), so say so plainly instead.
  async function checkStaffThenLoad() {
    try {
      const me = await api.staff.list("staff", "limit=1");
      if (!me.length) {
        api.staff.signOut();
        start();
        $("#staff-login-note").textContent = "This account isn't on the Roomiz staff list. Ask an admin to add it.";
        return;
      }
    } catch (err) { setStatus(err.message); return; }
    load();
  }
  start();
})();
