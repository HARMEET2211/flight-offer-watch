# Flight Offer Watch

Run `npm run report` with Node 26 and internet access, then open index.html. Run `npm test` for the boundary and integration checks. No package installation is required.

The collector checks Paytm BESTPRICE and EaseMyTrip EMTFIRST on their official pages. It reads the advertised benefit and booking date. Date-only deadlines remain unconfirmed. The adapters also recognize explicit clock times labelled IST or UTC after the date. Checkouts and other promotions are outside this pilot.

Each run appends one record per source to the local SQLite checks table, including run ID, UTC check time, source URL, outcome and observed offer fields or error. The offers table holds only the latest successful observations from the current batch. A failed check appears in the report and returns a nonzero exit code. Earlier observations remain in checks.

Inspect the audit with `sqlite3 -header -column offers.sqlite 'SELECT run, platform, checked, outcome, details FROM checks ORDER BY rowid DESC;'`. Back up offers.sqlite to retain local history. Git tracks the code and generated report. The database is local.

offers.json contains the original Phase 1 snapshot and the two tracked source addresses and codes. Every report run fetches the pages again. Date-only deadlines keep an unconfirmed cutoff through the stated Indian calendar date.

## Local operations

Run npm run report once to create the database. Search the generated dashboard by code, platform or terms, or select the ending-soon filter. Each report refresh also writes digest.txt with the eligible offers and unavailable sources.

An operator with access to the Mac account can run the following commands from the repository. Changes are audited in SQLite table reviews with the OS username and timestamp. They persist across collection runs. Hidden and expired offers stay out of the dashboard. Corrections continue to apply until edited again.

    npm run review -- hide paytm-bestprice
    npm run review -- restore paytm-bestprice
    npm run review -- edit emt-first correction.json
    npm run review -- add manual-offer new-offer.json

For edit, supply a JSON object containing only corrected fields. For add, supply platform, discount, terms and HTTPS source. Optional fields are code and deadline. Enter an exact timestamp with time zone only when supported by the source. Keep local database access limited to trusted Mac users. This dashboard and digest work offline after generation.

## Daily public refresh

The daily Mac automation runs `npm run daily` from this project. It checks both sources, records their outcomes in local SQLite, publishes the dashboard and digest together on the demo repository's main branch, then reads both public URLs and compares their contents to the pushed commit. A failed source appears as unavailable in the published snapshot and the command reports failure.

The Mac needs internet, Node, Git, and GitHub CLI signed in with write access to HARMEET2211/flight-offer-watch-demo. The local Pages checkout is ignored by Git. Use `npm run report` for a local-only refresh.

Trip search requires an explicit confirmed airport pair and inclusive travel window. Missing evidence produces zero matches. An operator can record verified rules using the existing review command and a patch containing a tripRules array. Each entry contains from and to (directional IATA codes), and start and end (YYYY-MM-DD travel dates). Record the official terms URL in source and material restrictions in terms. Use separate entries around blackout dates. An empty array withdraws all trip eligibility. Booking expiry is checked separately.
