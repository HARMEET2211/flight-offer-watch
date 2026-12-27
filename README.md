# Flight Offer Watch

Run `npm run report` with Node 26 and internet access, then open index.html. Run `npm test` for the boundary and integration checks. No package installation is required.

The collector checks Paytm BESTPRICE and EaseMyTrip EMTFIRST on their official pages. It reads the advertised benefit and booking date. These two adapters currently capture dates at day precision. Checkouts and other promotions are outside this pilot.

Each run appends one record per source to the local SQLite checks table, including run ID, UTC check time, source URL, outcome and observed offer fields or error. The offers table holds only the latest successful observations from the current batch. A failed check appears in the report and returns a nonzero exit code. Earlier observations remain in checks.

Inspect the audit with `sqlite3 -header -column offers.sqlite 'SELECT run, platform, checked, outcome, details FROM checks ORDER BY rowid DESC;'`. Back up offers.sqlite to retain local history. Git tracks the code and generated report. The database is local.

offers.json contains the original Phase 1 snapshot and the two tracked source addresses and codes. Every report run fetches the pages again. Date-only deadlines keep an unconfirmed cutoff through the stated Indian calendar date.
