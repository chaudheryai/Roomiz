// Tests for backend/schema.sql: the tables and who may do what.
// Runs the schema in PGlite (real Postgres compiled to WebAssembly), with a
// small stand-in for Supabase's roles and auth (lib/supabase-stub.sql).

import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const STAFF_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const VISITOR_ID = "33333333-3333-4333-8333-333333333333";

let db;

before(async () => {
  db = new PGlite();
  await db.exec(await readFile(new URL("./lib/supabase-stub.sql", import.meta.url), "utf8"));
  const schema = await readFile(new URL("../backend/schema.sql", import.meta.url), "utf8");
  await db.exec(schema);
  await db.exec(schema); // the setup guide says re-running is safe
  await db.exec(`
    insert into auth.users values ('${STAFF_ID}', 'staff@example.com'), ('${OTHER_USER_ID}', 'someone@example.com');
    insert into public.staff (user_id) values ('${STAFF_ID}');
  `);
});

/* ---------------------------------------------------------------------------
   Helpers: run SQL as a visitor, a signed-in non-staff user, or staff.
   --------------------------------------------------------------------------- */

async function runAs(role, userId, sql) {
  await db.exec(`select set_config('request.jwt.claim.sub', '${userId ?? ""}', false); set role ${role};`);
  try {
    return (await db.query(sql)).rows;
  } finally {
    await db.exec("reset role");
  }
}

const asVisitor = (sql) => runAs("anon", null, sql);
const asOtherUser = (sql) => runAs("authenticated", OTHER_USER_ID, sql);
const asStaff = (sql) => runAs("authenticated", STAFF_ID, sql);

// Expects the database to refuse, with an error matching `reason`.
const refused = (promise, reason) => assert.rejects(promise, reason);

const NOT_ALLOWED = /permission denied/;
const BLOCKED_BY_POLICY = /row-level security/;
const BAD_DATA = /check constraint/;

function signupSql({ email = "visitor@example.com", consent = true, status } = {}) {
  const extraColumn = status ? ", status" : "";
  const extraValue = status ? `, '${status}'` : "";
  return `insert into public.signups (client_id, full_name, email, consent, consent_text${extraColumn})
          values ('${VISITOR_ID}', 'Test Visitor', '${email}', ${consent}, 'I agree'${extraValue})`;
}

function profileSql(priorities) {
  return `insert into public.profiles (client_id, housing, sleep, clean, noise, study, guests, priorities)
          values ('${VISITOR_ID}', 'dorm', 'early', 4, 2, 'room', 'rarely', '{${priorities.join(",")}}')`;
}

function outsideSql({ basis = "public", link = "https://example.com/post" } = {}) {
  return `insert into public.outside_candidates (handle, source, info_basis, link)
          values ('u/test', 'Reddit', '${basis}', '${link}') returning created_by`;
}

/* ---------------------------------------------------------------------------
   Tests (they share one database and run in order)
   --------------------------------------------------------------------------- */

describe("Website visitors (publishable key)", () => {
  it("can add a sign-up, questionnaire, intro request and package interest", async () => {
    await asVisitor(signupSql());
    await asVisitor(profileSql(["sleep", "clean"]));
    await asVisitor(`insert into public.intro_requests (client_id, candidate_ref, candidate_name) values ('${VISITOR_ID}', 'alex', 'Alex K.')`);
    await asVisitor(`insert into public.package_interest (client_id, package) values ('${VISITOR_ID}', 'Roommate Match ($59.99)')`);
  });

  it("cannot read, change or delete sign-ups", async () => {
    await refused(asVisitor("select * from public.signups"), NOT_ALLOWED);
    await refused(asVisitor("update public.signups set status = 'customer'"), NOT_ALLOWED);
    await refused(asVisitor("delete from public.signups"), NOT_ALLOWED);
  });

  it("cannot set a staff-only status", async () => {
    await refused(asVisitor(signupSql({ status: "customer" })), BLOCKED_BY_POLICY);
  });

  it("cannot touch outside candidates at all", async () => {
    await refused(asVisitor("select * from public.outside_candidates"), NOT_ALLOWED);
    await refused(asVisitor(outsideSql()), NOT_ALLOWED);
  });
});

describe("Data checks", () => {
  it("requires consent on sign-ups", async () => {
    await refused(asVisitor(signupSql({ consent: false })), BAD_DATA);
  });

  it("requires a valid email", async () => {
    await refused(asVisitor(signupSql({ email: "not-an-email" })), BAD_DATA);
  });

  it("allows at most 3 priorities", async () => {
    await refused(asVisitor(profileSql(["sleep", "clean", "noise", "study"])), BAD_DATA);
  });

  it("requires outside candidates to say whether the info was public or given", async () => {
    await refused(asStaff(outsideSql({ basis: "overheard" })), BAD_DATA);
  });

  it("only accepts http(s) links for outside candidates", async () => {
    await refused(asStaff(outsideSql({ link: "javascript:alert(1)" })), BAD_DATA);
  });
});

describe("Signed-in accounts that are not staff", () => {
  it("see no sign-ups and no staff list", async () => {
    assert.deepEqual(await asOtherUser("select count(*)::int as n from public.signups"), [{ n: 0 }]);
    assert.deepEqual(await asOtherUser("select count(*)::int as n from public.staff"), [{ n: 0 }]);
  });

  it("cannot add outside candidates", async () => {
    await refused(asOtherUser(outsideSql()), BLOCKED_BY_POLICY);
  });
});

describe("Staff", () => {
  it("can read sign-ups and their own staff row", async () => {
    assert.deepEqual(await asStaff("select count(*)::int as n from public.signups"), [{ n: 1 }]);
    assert.deepEqual(await asStaff("select count(*)::int as n from public.staff"), [{ n: 1 }]);
  });

  it("can update a status, which also updates updated_at", async () => {
    const [row] = await asStaff(`update public.signups set status = 'contacted', staff_notes = 'emailed'
                                 returning status, updated_at > created_at as touched`);
    assert.deepEqual(row, { status: "contacted", touched: true });
  });

  it("can add outside candidates, recorded as created by them", async () => {
    const [row] = await asStaff(outsideSql());
    assert.equal(row.created_by, STAFF_ID);
  });

  it("cannot add more staff through the API (only in the SQL editor)", async () => {
    await refused(asStaff(`insert into public.staff (user_id) values ('${OTHER_USER_ID}')`), BLOCKED_BY_POLICY);
  });
});
