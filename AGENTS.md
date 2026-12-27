# Flight Offer Watch development

Run `npm run test:brief` for a compact check. If it fails, use `npm test` for the failure details. Run `npm run report` when a fresh source check is needed.

The collector, expiry rules, database audit and report generation run in Node.js. Keep routine runs deterministic. For a parser failure, inspect the failed platform, error and relevant offer text first. Avoid sending full pages, generated reports or database dumps to a model.

For routine development, read the changed module and its tests first. Reserve deeper model reasoning for ambiguous requirements, parser changes that affect eligibility, and failures that persist after inspecting the evidence.
