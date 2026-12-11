# Working together on Roomiz

## Suggested assignments

- **Imran (CEO):** Product direction, pitch copy, testing with class rubric.
- **Daniyal (COO):** Candidate review workflow, intro request operations and acceptance criteria.
- **Faizan (CTO):** JavaScript scoring, technical review, privacy and deployment.
- **Faisal (CMO):** Landing page copy, branding, conversion flow and outreach.
- **Srivats (CFO):** Prices, cost assumptions, financial notes and package economics.

These are **proposed tasks** for organizing a student project.

## Git workflow

1. File or pick a GitHub Issue.
2. Create a branch like `feature/update-profile`, `fix/mobile-layout` or `docs/pitch-notes`.
3. Make a small change and test the whole flow.
4. Open a pull request into `main` with one screenshot and a short description.
5. Have one other teammate review it before merging.
6. The live GitHub Pages site updates after the commit to `main` is published.

## Automated tests

Before opening a pull request, run `cd tests && npm install && npm test`. The suite takes about 5 seconds and needs Node.js and Chrome; see `tests/README.md`. It covers most of the checklist below automatically.

## Testing checklist

- Landing page works on desktop and phone.
- Dorm profile results are fictional residence-hall profiles.
- Apartment budget filter removes sample candidates over the limit.
- Priorities allow at most 3 selections.
- Request Intro adds a record visible in Demo admin.
- Changing request status works after page refresh.
- Package interest logs to Demo admin without asking for payment information.
- Reset Demo Data clears local profile and requests.
- Found elsewhere tab shows next to Your matches (can be hidden in Demo admin); outside cards look different from Roomiz profiles.
- Outside candidates with missing lifestyle answers show a limited (~) or "Not enough info" score.
- Linking an outside candidate to a Roomiz account moves it to the linked group; Unlink brings it back.
- With `config.js` empty, the Early access box says "Demo mode" and a sign-up appears in Demo admin.
- With the backend connected, a sign-up appears on `staff.html` after signing in; a private window without signing in sees no data.

**Never commit the Supabase `secret` / `service_role` key.** The publishable key in `config.js` is fine to commit.

**Never upload real student data or IDs into `data.js` or a GitHub repository.**
