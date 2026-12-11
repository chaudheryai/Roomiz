// Browser tests for the site connected to a backend.
// A fake Supabase (tests/lib/server.mjs) stands in for the real one and
// records every request, so these tests check exactly what the site sends.

import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";
import { FAKE_KEY, STAFF_EMAIL, STAFF_PASSWORD, startServer } from "./lib/server.mjs";

let server, browser, page, supabase;

before(async () => {
  server = await startServer();
  supabase = server.supabase;
  browser = await launchBrowser();
  page = browser.page;
});

after(async () => {
  await browser?.close();
  await server?.close();
});

beforeEach(async () => {
  supabase.reset();
  await page.goto(server.liveUrl());
  await page.eval(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(server.liveUrl());
  page.errors.length = 0;
});

/* ---------------------------------------------------------------------------
   Helpers
   --------------------------------------------------------------------------- */

const text = (selector) => page.eval((s) => document.querySelector(s)?.textContent ?? null, selector);
const click = (selector) => page.eval((s) => document.querySelector(s).click(), selector);
const count = (selector) => page.eval((s) => document.querySelectorAll(s).length, selector);

const fillSignup = ({ name = "Sam Test", email = "sam@example.com", consent = true } = {}) =>
  page.eval((name, email, consent) => {
    const form = document.querySelector("#signup-form");
    form.elements.name.value = name;
    form.elements.email.value = email;
    form.elements.consent.checked = consent;
    form.requestSubmit();
  }, name, email, consent);

// Waits for the site to send something to a table, and returns the last request.
async function waitForRequest(table, method = "POST") {
  for (let i = 0; i < 100; i++) {
    const found = supabase.sent(table, method);
    if (found.length) return found.at(-1);
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`No ${method} request to ${table}`);
}

// Public requests must use only the publishable key, and never ask for data back.
function assertPublicInsert(request) {
  assert.equal(request.apikey, FAKE_KEY);
  assert.equal(request.authorization, null, "visitors must not send a login token");
  assert.equal(request.prefer, "return=minimal", "visitors can't read rows, so they must not ask for them back");
  assert.match(request.body.client_id, /^[0-9a-f-]{36}$/);
}

async function openStaffPage() {
  await page.goto(server.liveUrl("staff.html"));
}

async function signInAsStaff(password = STAFF_PASSWORD) {
  await page.eval((email, password) => {
    const form = document.querySelector("#staff-login");
    form.elements.email.value = email;
    form.elements.password.value = password;
    form.requestSubmit();
  }, STAFF_EMAIL, password);
}

const hidden = (selector) => page.eval((s) => document.querySelector(s).classList.contains("hidden"), selector);

/* ---------------------------------------------------------------------------
   Tests
   --------------------------------------------------------------------------- */

describe("Early access sign-up (connected)", () => {
  it("says details are sent to the team", async () => {
    assert.match(await text("#signup-mode"), /sent securely/);
  });

  it("sends a sign-up with the right fields", async () => {
    await fillSignup();
    const request = await waitForRequest("signups");

    assertPublicInsert(request);
    const { client_id, consent_text, ...fields } = request.body;
    assert.deepEqual(fields, {
      full_name: "Sam Test",
      email: "sam@example.com",
      school: "UC Riverside",
      move_in_term: "Fall 2027",
      interested_in: "unsure",
      consent: true
    });
    assert.match(consent_text, /^I agree/);
    await page.waitFor(() => document.querySelector("#signup-form").elements.email.value === "");
  });

  it("does not send without consent or with an invalid email", async () => {
    await fillSignup({ consent: false });
    assert.match(await text("#signup-note"), /tick the box/);

    await fillSignup({ email: "not-an-email" });
    assert.match(await text("#signup-note"), /valid email/);

    assert.equal(supabase.sent("signups").length, 0);
  });

  it("keeps the form filled in and explains when the server fails", async () => {
    supabase.failNextInsert = "signups";
    await fillSignup();
    await page.waitFor(() => document.querySelector("#signup-note").textContent.includes("couldn't reach"));
    assert.equal(await page.eval(() => document.querySelector("#signup-form").elements.email.value), "sam@example.com");
    assert.equal(supabase.db.signups.length, 0);
  });

  it("never stores the email in the browser", async () => {
    await fillSignup();
    await waitForRequest("signups");
    await page.waitFor(() => JSON.parse(localStorage.getItem("roomiz-demo-v1")).signups?.length === 1);
    assert.doesNotMatch(await page.eval(() => localStorage.getItem("roomiz-demo-v1")), /sam@example\.com/);
  });
});

describe("Demo actions saved to the backend", () => {
  it("sends questionnaire answers with numbers and priorities", async () => {
    await page.eval(() => document.querySelector("#profile-form").requestSubmit());
    const request = await waitForRequest("profiles");

    assertPublicInsert(request);
    const { client_id, ...answers } = request.body;
    assert.deepEqual(answers, {
      housing: "dorm", sleep: "standard", clean: 3, noise: 2, study: "room", guests: "rarely",
      budget: null, priorities: ["sleep", "clean", "noise"]
    });
  });

  it("sends intro requests and package interest from the same visitor", async () => {
    await page.eval(() => document.querySelector("#profile-form").requestSubmit());
    const profile = await waitForRequest("profiles");

    await click(".request-intro");
    const intro = await waitForRequest("intro_requests");
    assertPublicInsert(intro);
    assert.ok(intro.body.candidate_ref && intro.body.candidate_name);

    await click(".package-interest");
    await click("#dialog-confirm");
    const interest = await waitForRequest("package_interest");
    assertPublicInsert(interest);
    assert.equal(interest.body.package, "Roommate Match ($59.99)");

    assert.equal(intro.body.client_id, profile.body.client_id);
    assert.equal(interest.body.client_id, profile.body.client_id);
  });
});

describe("Staff page", () => {
  beforeEach(async () => {
    // Something for staff to look at.
    await fillSignup();
    await waitForRequest("signups");
    await openStaffPage();
  });

  it("shows only the sign-in form before signing in", async () => {
    assert.equal(await hidden("#staff-login"), false);
    assert.equal(await hidden("#staff-app"), true);
  });

  it("rejects a wrong password", async () => {
    await signInAsStaff("wrong-password");
    await page.waitFor(() => document.querySelector("#staff-login-note").textContent.includes("Invalid"));
    assert.equal(await hidden("#staff-app"), true);
  });

  it("lists sign-ups after signing in, using the staff token", async () => {
    await signInAsStaff();
    await page.waitFor(() => document.querySelector(".staff-table"));
    assert.equal(await count(".staff-table tbody tr"), 1);
    assert.match(await text(".staff-table"), /sam@example\.com/);
    assert.match(await text("#staff-who"), new RegExp(STAFF_EMAIL));
    for (const read of supabase.requests.filter((r) => r.method === "GET")) {
      assert.match(read.authorization, /^Bearer /);
    }
  });

  it("saves a status change", async () => {
    await signInAsStaff();
    await page.waitFor(() => document.querySelector(".staff-select"));
    await page.eval(() => {
      const select = document.querySelector(".staff-select");
      select.value = "contacted";
      select.dispatchEvent(new Event("change"));
    });
    const update = await waitForRequest("signups", "PATCH");
    assert.match(update.path, /signups\?id=eq\./);
    assert.deepEqual(update.body, { status: "contacted" });
    assert.match(update.authorization, /^Bearer /);
  });

  it("opens every tab", async () => {
    await signInAsStaff();
    await page.waitFor(() => document.querySelector(".staff-table"));
    for (const table of ["intro_requests", "package_interest", "profiles", "outside_candidates"]) {
      await click(`.staff-tab[data-table="${table}"]`);
      await waitForRequest(table, "GET");
    }
    assert.deepEqual(page.errors, []);
  });

  it("adds an outside candidate only with an info source", async () => {
    await signInAsStaff();
    await page.waitFor(() => document.querySelector(".staff-table"));
    await click('.staff-tab[data-table="outside_candidates"]');
    const submit = (fields) => page.eval((fields) => {
      const form = document.querySelector("#outside-new");
      for (const [name, value] of Object.entries(fields)) form.elements[name].value = value;
      form.requestSubmit();
    }, fields);

    await submit({ handle: "u/new_roomie" });
    assert.match(await text("#outside-note"), /where the info came from/);

    await submit({ info_basis: "public", link: "https://example.com/post/1", budget: "1100" });
    const request = await waitForRequest("outside_candidates");
    assert.equal(request.body.handle, "u/new_roomie");
    assert.equal(request.body.budget, 1100);
    assert.equal(request.body.school, null);
    assert.match(request.authorization, /^Bearer /);
    await page.waitFor(() => document.querySelector(".staff-table")?.textContent.includes("u/new_roomie"));
  });

  it("hides the data again after signing out", async () => {
    await signInAsStaff();
    await page.waitFor(() => document.querySelector(".staff-table"));
    await click("#staff-signout");
    assert.equal(await hidden("#staff-app"), true);
    assert.equal(await hidden("#staff-login"), false);
  });
});

describe("Demo mode (config.js empty)", () => {
  it("sends nothing anywhere", async () => {
    await page.goto(server.demoUrl());
    await fillSignup();
    await page.eval(() => document.querySelector("#profile-form").requestSubmit());
    await click(".request-intro");
    assert.equal(supabase.requests.length, 0);
  });

  it("staff page explains that the backend isn't connected", async () => {
    await page.goto(server.demoUrl("staff.html"));
    assert.equal(await hidden("#staff-offline"), false);
    assert.equal(await hidden("#staff-login"), true);
  });
});
