# Roomiz — Room Right. (Investor Demo)

A polished **static, interactive roommate concierge prototype** designed for a UCR investor pitch. Includes a student questionnaire, fictional compatibility matches, mock introduction requests, a Move-in concierge plan (move booking, shared roommate checklist, move-day timeline and parent updates), proposed service packages and a browser-local admin preview with partner-crew capacity.

> **Demo only:** All student names are fictional and all scores are illustrative. This prototype does **not** confirm UCR enrollment, verify identity, communicate with students, accept payment, place roommates, or store data in a real database. It is not affiliated with UC Riverside.

## Try it immediately

1. Download or clone the repository.
2. Open **`index.html`** in Chrome, Edge, Safari or Firefox. No build step or npm installation is required.
3. Scroll to **Interactive prototype** and complete the questionnaire.
4. Click **Find my demo matches** and select **Request intro** on a sample profile.
5. Click **3. Move-in plan**. Your most recent intro request becomes the *confirmed roommate (demo)*. Pick a home area, hall, date, arrival window and load size, watch the live crew-time estimate, then click **Book move (demo)**. Split the shared checklist (duplicates are flagged), review the generated move-day timeline, and click **Advance status (demo)** to step through the parent updates up to the week 4 check-in.
6. Click **4. Demo admin** to see the local request (you can change its mock status) and the **Move-in bookings** section: assign a partner crew and check the per-date partner-crew capacity bars. **Simulate peak move-in week** adds clearly fictional bookings so the bars turn amber and red.
7. Open the **Found elsewhere (Internal)** tab next to **2. Your matches** to see outside candidates (see the next section). It can be hidden from **4. Demo admin**.
8. Visit **Packages** and click **Preview package interest**. Confirm in the popup to record a mock customer-interest action in Admin. **See how move-in works** on the Move-In card jumps straight to the Move-in plan tab.

The prototype deliberately uses **localStorage**, so records stay in that browser and can be cleared with **Reset demo data** (which also clears move-in bookings and the checklist). Other teammates, browser sessions, or devices will **not** see the same requests.

## Real database (optional)

The site can save real customers to a database, while staying on GitHub Pages.
- **What it saves:** early-access sign-ups (name, email, consent), questionnaire answers, intro requests and package interest.
- **Where:** a hosted [Supabase](https://supabase.com) database.
- **Who sees it:** staff, by signing in at `staff.html`. The staff page also holds internal *Found elsewhere* records.
- **Rules:** visitors can only add rows, never read them, and the database enforces that with row-level security.

To turn it on, run `backend/schema.sql` in Supabase and fill in `config.js`. Step-by-step instructions are in [`backend/README.md`](backend/README.md). While `config.js` is empty, the site stays a pure demo and the **Early access** box says so.

## Put it on GitHub Pages (no backend, no build)

1. Sign in to [GitHub](https://github.com/) and use the existing `chaudheryai/Roomiz` repository. Choose **Public** if using GitHub Pages on a free personal account.
2. Extract the ZIP and upload **the files inside** `roomiz-github-starter` to the **root** of the repository. Upload `index.html`, `styles.css`, `app.js`, `data.js`, the `assets/` folder, and the README. You can upload with **Add file → Upload files**. Hidden `.github/` templates may be added via Git or the GitHub file editor.
3. Commit to the `main` branch.
4. Open your repository's **Settings → Pages**.
5. Under **Build and deployment**, set **Source: Deploy from a branch**, **Branch: main**, **Folder: / (root)**, then **Save**.
6. Once GitHub finishes publishing, your site is typically at `https://YOUR-USERNAME.github.io/Roomiz/` (substitute your actual username/repository name). Check **Settings → Pages** for the real published URL.

Because this is a zero-dependency static site, you do not need React, Vite, npm, a database, or GitHub Actions to deploy. A static foundation is a good way to demo the service before building a production application. See [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Files

```
roomiz-github-starter/
├── index.html               # Site sections, questionnaire, package cards
├── styles.css               # Responsive design / brand styling
├── data.js                  # Fictional candidate dataset
├── app.js                   # Match scoring, intro requests, package interest, move-in concierge, local admin
├── config.js                # Supabase URL + publishable key (empty = demo mode)
├── backend.js               # Small fetch-based connector to Supabase (no libraries)
├── staff.html / staff.js    # Staff sign-in and customer list (needs the backend)
├── backend/
│   ├── schema.sql           # Tables + row-level security; run once in Supabase
│   └── README.md            # Backend setup guide
├── tests/                   # Automated tests (npm test); see tests/README.md
├── assets/
│   ├── favicon.svg
│   └── roomiz_logo.png      # Logo (header, demo panel, footer, favicon)
├── .github/
│   └── ISSUE_TEMPLATE/
│       └── feature-request.md
├── CONTRIBUTING.md          # Suggested team workflow
├── DEMO_SCRIPT.md           # Two-minute investor demo walkthrough
├── SECURITY_AND_NEXT_STEPS.md
└── README.md
```

## Modify the content

- **Name, tagline, hero, packages, text:** Edit `index.html`.
- **Brand colors, font sizes, responsive layouts:** Edit `styles.css` (look for `:root`).
- **Fictional roommate profiles:** Edit `data.js`. Keep them clearly labeled fictional.
- **Compatibility weighting, search filters, actions:** Edit `app.js`.
- **Move-in service area:** `const MOVE_RADIUS_MILES = 75;` at the top of the *Move-in concierge* section of `app.js`. Home areas farther than this show an "Outside our partner movers' area" notice, are saved as out-of-area referrals, and don't use a partner crew slot. Moves inside the radius would be performed by a licensed partner mover (California requires a permit to move household goods for pay). The same section holds the other move-in assumptions: partner crew count and moves per crew per day (4 × 3 = 12 slots per date), the crew-time formula (1.5 h base + 0.05 h per box + 0.25 h per large item + drive at 40 mph each way), and the sample home areas, halls, dates, checklist items and fictional partners.
- **Price:** Current pricing is **$59.99** (Roommate Match) and **$349.99** (Match + Move-In). Update the visible pricing in `index.html` and labels in package buttons if the business model changes.

### Found elsewhere (outside candidates, internal)

Possible roommates the team finds outside Roomiz: admitted-student groups, Reddit, Facebook and the existing candidate pool. The tab shows by default and can be hidden from Demo admin.

- **Kept apart:** own tab, own records (`state.outside`), dashed violet cards with a *Found elsewhere · not a Roomiz user* badge. Regular match cards carry a blue *Roomiz profile* badge.
- **Same matching:** cards are scored with the same `compatibility()` function and housing/budget `fitIssues()` filter as **2. Your matches**. Unknown lifestyle answers are skipped, not guessed: 5 of 5 known gives a normal score, 2–4 gives a `~` *limited* score, fewer than 2 gives *Not enough info* (`MIN_SCORE_FACTORS`).
- **Fields:** name or handle, source, link to the original post or profile, school, move-in date, budget, housing and location preference, lifestyle answers and notes, date found, contact status, and where the info came from (posted publicly / shared with us directly, required).
- **Adding a source:** add a line to `OUTSIDE_SOURCES` in the *Found elsewhere* section of `app.js`. Optionally add a colour for it in `styles.css` (`.source-tag[data-source="…"]`).
- **Joining Roomiz:** **Link to Roomiz account** (or choosing *Joined Roomiz*) opens a picker that suggests accounts whose name matches the handle. Linking marks the record *Joined Roomiz* and moves it out of the list into a *linked* group, so the person never shows twice. Records with the same link or handle are merged with it. **Unlink** undoes a mistake.
- **Duplicates:** saving a record with the same link, or the same handle from the same source, as an existing one asks for confirmation first.
- **Sample data:** `ROOMIZ_OUTSIDE_SAMPLES` in `data.js` is fictional, with example.com links. **Reset demo data** restores it.

### Connection flow (I'm interested → match on join)

- **Students** see an *Also found outside Roomiz* section under **2. Your matches**: the same scoring and filters, but no handle, link or contact details (only a first name, or just the source). **I'm interested** notifies the team; tapping again withdraws.
- **Team** sees, on each card in **Found elsewhere**, how many students want to connect and who. **Tell them N want to connect (demo)** logs an outreach message to the candidate and marks them *Reached out*.
- **On join:** linking the candidate to a Roomiz account matches them automatically with every waiting student. Each student gets an update and a *New matches* box with **Request intro**; the new member gets a welcome listing their matches; the team gets a summary. **Unlink** takes the automatic matches back and tells the students.
- **Notifications** to everyone are listed in **4. Demo admin → Notifications**. Nothing is actually sent. Fictional interest from other sample students is in `ROOMIZ_OUTSIDE_INTEREST_SAMPLES` in `data.js`.

### Matching explanation

The mock algorithm filters by housing type, applies the selected maximum rent for off-campus profiles, and ranks sample candidates based on sleep, cleanliness, noise, study style, and guests. The three selected priorities increase the weight of those factors. Scores are **illustrative demo indicators**, not scientifically validated compatibility probabilities.

## Recommended team workflow

- Create a GitHub **Organization** or use one founder's repo and invite the others as collaborators.
- Never share GitHub login credentials; invite each teammate with their own GitHub account.
- Protect `main` when possible and use feature branches, e.g. `feature/questionnaire`, `feature/pricing`.
- Open pull requests, ask another founder for review, and merge after previewing.
- Use **Issues** to assign tasks, bugs and improvements.

See `CONTRIBUTING.md` for suggested roles and conventions.

## Next step: moving from demo to actual service

GitHub Pages serves static files. With the Supabase backend connected, the **Early access** form can collect names and emails with consent. Only staff can read them. **Never collect student IDs, payments or sensitive details.** A full product still needs student logins, authentication, real consent checks, protected data storage, staff permissions, payment processing, operational workflows, and a privacy policy. See `SECURITY_AND_NEXT_STEPS.md`.

## Attribution and context

Built around the Roomiz Activity 2 MVP plan (profile → curated shortlist → introduction request) and the team's proposed $0 / $59.99 / $349.99 offers. The move-in booking, partner crew assignment, partner discounts and parent messages are simulated: nothing is booked, charged, dispatched or sent, and no partnerships exist yet. The optional matching shortlist and admin interface are a demonstration, not evidence of real customer traction.