// Browser tests for the demo site (config.js empty, everything in localStorage).
// Run: npm test   (from the tests folder)

import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { launchBrowser } from "./lib/browser.mjs";
import { startServer } from "./lib/server.mjs";

let server, browser, page;

before(async () => {
  server = await startServer();
  browser = await launchBrowser();
  page = browser.page;
});

after(async () => {
  await browser?.close();
  await server?.close();
});

// Every test starts from a clean demo, like a first-time visitor.
beforeEach(async () => {
  await page.setViewport(1280, 900);
  await page.goto(server.demoUrl());
  await page.eval(() => localStorage.clear());
  await page.goto(server.demoUrl());
  page.errors.length = 0;
});

/* ---------------------------------------------------------------------------
   Helpers. Each one does a single user action or reads one thing.
   --------------------------------------------------------------------------- */

const openTab = (view) => page.eval((v) => document.querySelector(`.demo-tab[data-view="${v}"]`).click(), view);

// Fills in the questionnaire (defaults unless given) and submits it.
const submitProfile = (answers = {}) => page.eval((answers) => {
  const form = document.querySelector("#profile-form");
  for (const [name, value] of Object.entries(answers)) {
    if (name === "priority") {
      form.querySelectorAll('input[name="priority"]').forEach((box) => { box.checked = value.includes(box.value); });
    } else {
      form.elements[name].value = value;
      form.elements[name].dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  form.requestSubmit();
}, answers);

const savedState = () => page.eval(() => JSON.parse(localStorage.getItem("roomiz-demo-v1")));
const count = (selector) => page.eval((s) => document.querySelectorAll(s).length, selector);
const text = (selector) => page.eval((s) => document.querySelector(s)?.textContent ?? null, selector);
const click = (selector) => page.eval((s) => document.querySelector(s).click(), selector);
const outsideCard = (id) => `.outside-card[data-id="${id}"]`;

// Shown names and scores of the regular Roomiz match cards, in order.
const matchCards = () => page.eval(() =>
  [...document.querySelectorAll("#matches-area .candidate-card:not(.outside-card)")].map((card) => ({
    name: card.querySelector("strong").textContent,
    score: card.querySelector(".match-pill").textContent
  })));

// Changes an outside candidate's contact status from its card.
const setContactStatus = (id, status) => page.eval((id, status) => {
  const select = document.querySelector(`.contact-status[data-id="${id}"]`);
  select.value = status;
  select.dispatchEvent(new Event("change"));
}, id, status);

// Fills in and saves the "Add outside candidate" form.
const addOutsideCandidate = (fields) => page.eval((fields) => {
  if (!document.querySelector("#outside-form")) document.querySelector("#outside-add").click();
  const form = document.querySelector("#outside-form");
  for (const [name, value] of Object.entries(fields)) form.elements[name].value = value;
  form.requestSubmit();
}, fields);

// Links an outside candidate to a Roomiz account through the link dialog.
async function linkToAccount(candidateId, userId) {
  await setContactStatus(candidateId, "joined");
  await page.waitFor(() => document.querySelector("#link-dialog").open);
  await page.eval((userId) => { document.querySelector("#link-user").value = userId; }, userId);
  await click("#link-confirm");
}

async function unlinkFirst() {
  await page.eval(() => { document.querySelector("#outside-converted").open = true; });
  await click(".outside-unlink");
}

// The original scoring formula, written out independently, so a change to the
// shared compatibility() function that alters regular match scores fails here.
function referenceScore(candidate, profile) {
  const weights = { sleep: 3, clean: 3, noise: 3, study: 2, guests: 2 };
  let score = 0, max = 0;
  for (const [field, base] of Object.entries(weights)) {
    const weight = base * (profile.priority.includes(field) ? 2 : 1);
    const similarity = field === "clean" || field === "noise"
      ? Math.max(0, 1 - Math.abs(Number(profile[field]) - Number(candidate[field])) / 4)
      : profile[field] === candidate[field] ? 1 : 0.45;
    score += similarity * weight;
    max += weight;
  }
  return Math.round(65 + 35 * (score / max));
}

/* ---------------------------------------------------------------------------
   Tests
   --------------------------------------------------------------------------- */

describe("Questionnaire and matches", () => {
  it("ranks the top 5 Roomiz candidates with the original scoring formula", async () => {
    await submitProfile();
    const { profile } = await savedState();
    const candidates = await page.eval(() => window.ROOMIZ_CANDIDATES);

    const expected = candidates
      .filter((c) => c.housing === profile.housing)
      .map((c) => ({ name: c.name, score: referenceScore(c, profile) + "%*" }))
      .sort((a, b) => parseInt(b.score) - parseInt(a.score))
      .slice(0, 5);
    assert.deepEqual(await matchCards(), expected);
  });

  it("only shows apartment candidates within the maximum rent", async () => {
    await submitProfile({ housing: "apartment", budget: "950" });
    const candidates = await page.eval(() => window.ROOMIZ_CANDIDATES);
    const shown = await matchCards();

    assert.ok(shown.length > 0, "expected at least one match");
    for (const { name } of shown) {
      const candidate = candidates.find((c) => c.name === name);
      assert.equal(candidate.housing, "apartment", name);
      assert.ok(candidate.budget <= 950, `${name} costs ${candidate.budget}`);
    }
  });

  it("allows at most 3 priorities", async () => {
    // Three are ticked by default; ticking a fourth is undone with a note.
    await page.eval(() => document.querySelector('input[name="priority"][value="study"]').click());
    assert.equal(await count('input[name="priority"]:checked'), 3);
    assert.match(await text("#form-note"), /up to three/);
  });
});

describe("Found elsewhere tab", () => {
  it("shows next to Your matches by default and can be hidden from Demo admin", async () => {
    const tabVisible = () => page.eval(() => !document.querySelector("#tab-outside").classList.contains("hidden"));
    assert.equal(await tabVisible(), true);

    await openTab("admin");
    await click("#toggle-internal");
    assert.equal(await tabVisible(), false);

    await page.reload();
    assert.equal(await tabVisible(), false, "the setting should survive a reload");
  });

  it("lists every sample candidate, marked as not a Roomiz user", async () => {
    await openTab("outside");
    const samples = await page.eval(() => window.ROOMIZ_OUTSIDE_SAMPLES.length);
    assert.equal(await count(".outside-card"), samples);
    assert.match(await text(".outside-card"), /not a Roomiz user/);
  });

  it("gives a full, limited (~) or no score depending on how much we know", async () => {
    await submitProfile();
    await openTab("outside");

    // All 5 lifestyle answers known
    assert.equal(await count(`${outsideCard("out-sample-10")} .match-pill:not(.limited)`), 1);
    // Only 2 of 5 known
    assert.match(await text(`${outsideCard("out-sample-3")} .match-pill.limited`), /^~\d+%\*/);
    // Only 1 of 5 known
    assert.equal(await text(`${outsideCard("out-sample-5")} .score-pill`), "Not enough info");
  });

  it("filters by source", async () => {
    await openTab("outside");
    await page.eval(() => {
      const select = document.querySelector("#outside-source");
      select.value = "reddit";
      select.dispatchEvent(new Event("change"));
    });
    const redditSamples = await page.eval(() => window.ROOMIZ_OUTSIDE_SAMPLES.filter((r) => r.source === "reddit").length);
    assert.equal(await count(".outside-card"), redditSamples);
  });

  it("refuses unsafe links and records without an info source", async () => {
    await openTab("outside");
    const before = await count(".outside-card");

    await addOutsideCandidate({ handle: "Test Person", link: "javascript:alert(1)", basis: "public" });
    assert.notEqual(await text("#outside-form-note"), "", "expected a message about the link");

    await addOutsideCandidate({ link: "https://example.com/test", basis: "" });
    assert.notEqual(await text("#outside-form-note"), "", "expected a message about where the info came from");

    assert.equal(await count(".outside-card"), before, "nothing should have been saved");
  });

  it("adds, edits and deletes an outside candidate", async () => {
    await openTab("outside");
    const before = await count(".outside-card");
    const cardNamed = (name) => page.eval((name) =>
      [...document.querySelectorAll(".outside-card")].find((c) => c.querySelector("strong").textContent === name)?.dataset.id ?? null, name);

    await addOutsideCandidate({ handle: "Test Person", link: "https://example.com/test", basis: "direct", sleep: "early", clean: "4", notes: "<b>bold?</b>" });
    assert.equal(await count(".outside-card"), before + 1);
    const id = await cardNamed("Test Person");
    assert.ok(id, "new card should be listed");
    assert.equal(await count(`${outsideCard(id)} b`), 0, "notes must be shown as text, not HTML");

    await click(`.outside-edit[data-id="${id}"]`);
    assert.equal(await page.eval(() => document.querySelector("#outside-form").elements.handle.value), "Test Person");
    await addOutsideCandidate({ handle: "Test Person Edited" });
    assert.equal(await cardNamed("Test Person Edited"), id);

    await click(`.outside-delete[data-id="${id}"]`);
    assert.equal(await count(".outside-card"), before);
    assert.equal((await savedState()).outside.length, before);
  });

  it("asks before saving a duplicate of an existing record", async () => {
    await openTab("outside");
    const sample = await page.eval(() => window.ROOMIZ_OUTSIDE_SAMPLES[0]);
    await addOutsideCandidate({ handle: "Someone Else", source: sample.source, link: sample.link, basis: "public" });
    assert.match(await page.eval(() => window.lastConfirm), new RegExp("This looks like " + sample.handle.replace(/[/.]/g, "\\$&")));
  });

  it("linking to a Roomiz account moves the record to the linked group; Unlink brings it back", async () => {
    await openTab("outside");
    const before = await count(".outside-card");

    await linkToAccount("out-sample-1", "sam");
    assert.equal(await count(".outside-card"), before - 1);
    assert.equal(await count(outsideCard("out-sample-1")), 0);
    assert.match(await text("#outside-converted summary"), /1/);
    await openTab("admin");
    assert.equal(await text("#outside-linked-count"), "1");

    await openTab("outside");
    await unlinkFirst();
    assert.equal(await count(".outside-card"), before);
  });
});

describe("Connection flow (I'm interested → match on join)", () => {
  it("shows students outside candidates without any handle or link", async () => {
    await submitProfile();
    assert.ok(await count(".outside-student .outside-card") > 0);
    const html = await page.eval(() => document.querySelector(".outside-student").innerHTML);
    assert.doesNotMatch(html, /u\/|example\.com|_sample/);
  });

  it("I'm interested notifies the team, and tapping again withdraws", async () => {
    await submitProfile();
    const button = '.interest-btn[data-id="out-sample-1"]';

    await click(button);
    let state = await savedState();
    assert.equal(state.outsideInterest.filter((i) => i.candidateId === "out-sample-1").length, 3, "2 sample students + you");
    assert.match(state.notifications.at(-1).text, /You \(demo student\) is interested in .*3 students interested so far/);
    assert.equal(state.notifications.at(-1).to, "team");
    assert.equal(await count(`${button}.is-interested`), 1);

    await click(button);
    state = await savedState();
    assert.equal(state.outsideInterest.filter((i) => i.candidateId === "out-sample-1").length, 2);
    assert.match(state.notifications.at(-1).text, /withdrew interest/);
  });

  it("the team sees who is interested and can tell the candidate", async () => {
    await openTab("outside");
    assert.match(await text(`${outsideCard("out-sample-1")} .interest-box`), /Maya.*Theo|Theo.*Maya/s);

    await click('.tell-candidate[data-id="out-sample-1"]');
    const state = await savedState();
    assert.equal(state.notifications.at(-1).to, "candidate");
    assert.match(state.notifications.at(-1).text, /2 students on Roomiz would like to connect/);
    assert.notEqual(await text(`${outsideCard("out-sample-1")} .told-note`), null);
  });

  it("telling a not-contacted candidate marks them Reached out", async () => {
    // No sample with interest starts as not contacted, so set one first.
    await openTab("outside");
    await setContactStatus("out-sample-8", "not-contacted");
    await click('.tell-candidate[data-id="out-sample-8"]');
    const record = (await savedState()).outside.find((r) => r.id === "out-sample-8");
    assert.equal(record.status, "reached-out");
  });

  it("linking a candidate matches them with every interested student and notifies both sides", async () => {
    await submitProfile();
    await click('.interest-btn[data-id="out-sample-1"]');
    await openTab("outside");
    await linkToAccount("out-sample-1", "sam");

    let state = await savedState();
    assert.deepEqual(
      state.connections.map((c) => c.studentName).sort(),
      ["Maya (sample student)", "Theo (sample student)", "You (demo student)"]
    );
    assert.ok(state.connections.every((c) => c.userId === "sam"));
    const sentTo = new Set(state.notifications.map((n) => n.to));
    for (const who of ["student", "member", "team"]) assert.ok(sentTo.has(who), "no notification to " + who);

    // The student sees the update and the new match.
    await openTab("matches");
    assert.notEqual(await text(".updates-box"), null);
    assert.match(await text(".connections-box"), /Sam N\./);

    // Unlinking takes the automatic matches back.
    await openTab("outside");
    await unlinkFirst();
    state = await savedState();
    assert.equal(state.connections.length, 0);
    assert.equal(state.outsideInterest.filter((i) => i.candidateId === "out-sample-1" && i.status === "waiting").length, 3);
  });
});

describe("Demo admin, early access and reset", () => {
  it("records an intro request and keeps its status after a reload", async () => {
    await submitProfile();
    await click(".request-intro");
    await openTab("admin");
    assert.equal(await text("#request-count"), "1");

    await click(".status-button");
    await page.reload();
    await openTab("admin");
    assert.match(await text("#admin-list"), /Reviewed \(demo\)/);
  });

  it("records package interest without asking for payment", async () => {
    await page.eval(() => document.querySelector(".package-interest").click());
    assert.equal(await page.eval(() => document.querySelector("#package-dialog").open), true);
    assert.equal(await count("#package-dialog input"), 0, "the dialog must not ask for any details");
    await click("#dialog-confirm");
    await openTab("admin");
    assert.equal(await text("#interest-count"), "1");
  });

  it("early access sign-up stays in the browser in demo mode, without the email", async () => {
    assert.match(await text("#signup-mode"), /Demo mode/);
    await page.eval(() => {
      const form = document.querySelector("#signup-form");
      form.elements.name.value = "Sam Test";
      form.elements.email.value = "sam@example.com";
      form.elements.consent.checked = true;
      form.requestSubmit();
    });
    await page.waitFor(() => JSON.parse(localStorage.getItem("roomiz-demo-v1")).signups?.length === 1);
    assert.doesNotMatch(await page.eval(() => localStorage.getItem("roomiz-demo-v1")), /sam@example\.com/);
    await openTab("admin");
    assert.match(await text("#admin-list"), /Early access: Sam Test/);
  });

  it("Reset demo data clears activity and restores the sample candidates", async () => {
    await submitProfile();
    await click(".request-intro");
    await click('.interest-btn[data-id="out-sample-1"]');
    await openTab("outside");
    await click(`.outside-delete[data-id="out-sample-2"]`);

    await openTab("admin");
    await click("#reset-demo");
    const state = await savedState();
    const samples = await page.eval(() => window.ROOMIZ_OUTSIDE_SAMPLES.length);
    assert.equal(state.requests.length, 0);
    assert.equal(state.outside.length, samples);
    assert.equal(state.connections.length, 0);
    assert.equal(state.notifications.length, 0);
  });
});

describe("Move-in plan layout", () => {
  for (const width of [1280, 900]) {
    it(`keeps the movers description inside the estimate box at ${width}px`, async () => {
      await page.setViewport(width, 900);
      await submitProfile();
      await click(".request-intro");
      await openTab("movein");
      const box = await page.waitFor(() => {
        const crew = document.querySelector("#est-crew");
        if (!crew) return null;
        const outer = crew.closest(".estimate-box").getBoundingClientRect();
        const inner = crew.getBoundingClientRect();
        return { crewRight: inner.right, boxRight: outer.right, crewLeft: inner.left, boxLeft: outer.left };
      });
      assert.ok(box.crewRight <= box.boxRight, `text ends at ${box.crewRight}, box at ${box.boxRight}`);
      assert.ok(box.crewLeft >= box.boxLeft);
    });
  }
});

describe("No JavaScript errors", () => {
  it("runs through every tab without errors", async () => {
    await submitProfile();
    for (const view of ["profile", "matches", "outside", "movein", "admin"]) await openTab(view);
    assert.deepEqual(page.errors, []);
  });
});
