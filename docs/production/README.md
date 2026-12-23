# Luminary · From the approved prototype to a working day

**23 December 2026 · Production proposal for Mari**

Base `origin/develop` at `dd0013b` · branch `codex/luminary-production`

**Decided with Mari** — South Africa first, international fallback, and an open-data pilot with no new recurring API spend wherever possible. Keep the current Expo app and Supabase project. Treat paid options as experiments that need evidence and a separate spending decision.

**My recommendation** — Make a real lunch the first milestone. Sign in, skip nutrition targets, schedule lunch, check the portion, log it offline and reopen the app. A single entry should explain every change in Today, Plan, Meals, History and Growth. Undo from History should put lunch back on the plan. This proves the design, persistence and nutrition pipeline together before we migrate every tracker.

[Screen and storage contracts](records.md) · [Food, recipes and training engines](engines.md) · [Provider evidence and live SA results](research.md) · [Repeatable probe](probe.cjs)

## Implementation status

The production branch has a runnable web pilot. It includes Today, Plan, Trackers and Growth, with Profile accessible from Today. The test build uses a local fixture account and does not require a paid service.

| Milestone | Current state |
| --- | --- |
| Preserve the base | Isolated worktree, pinned design references, additive migrations and local PostgreSQL rehearsals. Hosted upgrade and restore rehearsal pending. |
| One real lunch | A single dated meal log powers Today, Plan, Meals, History and Growth. Verified double-tap, failed backend writes, reload, catch-up, a second browser session and undo. |
| Food capture | Shared whole-word generic matching, ZA aliases, GTIN validation, exact-code barcode lookup and label discrepancy review. Larger ZA coverage and on-device label OCR remain open. |
| Recipes and groceries | Grounded bowl variations, week and month planning, manual pack prices, per-week shopping lists and a shared local grocery allowance. Broader recipe families, pantry carryover, full budget allocation and cross-device Budget persistence remain open. |
| Personal workouts | Mixed workout types, duration and day choices, preview before save, equipment-free home alternatives and manual/guided completion deduplication on one device. Cross-device sessions, performance-based progression and training review remain open. |
| Rest of the day | Quick log, dated tasks and notes, shared Plan and Activity entry points. Setup redesign, richer History and Growth, usual work hours, reminders and full visual QA remain open. |
| Pilot rollout | Browser and embedded PostgreSQL checks passed. Hosted migration, iOS and Android verification and rollout remain open. |

### Run the test build

The browser fixture has synthetic data only. To recreate it, export the web app with `EXPO_PUBLIC_SUPABASE_URL` set to `http://127.0.0.1:18124` and a dummy `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Run `mobile/scripts/test-planned-lunch-web.cjs` with `LUMINARY_TEST_PORT=18124` and `LUMINARY_WEB_ROOT` pointing at the export. Use `--serve` to open `/demo`. Use `--pilot` for the browser tests, with `PLAYWRIGHT_MODULE` and `CHROME_EXECUTABLE` pointing to the local installation if necessary.

For the isolated database check, run `node supabase/tests/planned-meals-postgres.cjs` with the `@electric-sql/pglite` package available. Set `PGLITE_MODULE` to its path if it lives outside the repository. Before hosted testing, apply the three production-branch migrations to staging and rehearse synthetic account data with the deployed policies.

## What the pilot should do

| Moment | What the person sees | What makes it work |
| --- | --- | --- |
| “I had pap, two eggs and chakalaka.” | Three editable items. Ask about the portion of cooked pap, how the eggs were prepared and any oil. Remember the person's confirmed bowl size for next time. | Local vocabulary and preparation states, reviewed ingredient records, serving conversions and a single meal draft. |
| Scan an unfamiliar pack | If the exact variant is known, show the brand, serving and source. Otherwise offer label capture, manual entry or search. | Exact barcode lookup, on-device label reading where available, arithmetic checks and a private product record. |
| “Give me a dairy-free dinner for two in 25 minutes.” | A recipe with quantities, method, time, source and nutrition per serving. One tap to change a component and review the result. | Reviewed recipe families and allowed substitutions generate new combinations. AI can propose variations within those rules. |
| “I have 20 minutes at home this week.” | One session on the chosen day. Explain the selection and offer shorter or equivalent moves. | A reviewed movement library, availability, equipment, time and past feedback. No AI call required. |
| “Can I afford this week?” | A whole-pack estimate, any prices still missing and the grocery allowance remaining. | A single Budget allowance and user-confirmed prices. Only a recorded purchase changes cash. |

## What we learned on this branch

- **Food identity comes first.** In a live eight-code check, Open Food Facts returned six candidates. Three had more than a 5% difference between their reported kJ and converted kcal. The sample is small and unverified against physical labels. The UK adapter ranked papadums first for “pap”. A source badge alone cannot establish that the food matches.
- **Recipe coverage is the limiting factor.** The 108-recipe catalogue yielded four dinners under the existing 30-minute filter, zero with the vegetarian tag. Start with missing combinations and measured ingredients. A model that only reorders the current list cannot fill an empty slot.
- **Workouts already have a foundation.** There are 187 movement entries. Asking the current generator for one day produced two sessions in each of five categories. Its input takes a single category and has no equipment inventory. Build the weekly scheduler and feedback loop before buying exercise content.
- **A default in the design conflicts with the database.** Registration starts with totals only. The current meal-plan sync throws without a target and the original plan schema requires all four targets. Fix this in the first milestone. Never silently assign 2,000 kcal to make a write pass.

## Delivery sequence

Each row ends in a walkthrough for Mari. Keep each change independently switchable and maintain the existing experience until the corresponding journey passes. Effort estimates should follow the first migration rehearsal and device run.

| Order | Work to ship behind a flag | Exit check |
| --- | --- | --- |
| 0 · Protect the base | Reconcile any needed uncommitted changes from the original checkout separately. Capture the selected design references and test fixtures. Compare deployed schema with migrations on a staging copy, inventory old local records and check restoration. | An existing account, an empty account and an offline queue survive upgrade, rollback and sign-out without mixing data. |
| 1 · One real lunch | Add the approved tab shell, real sign-in/resume and minimal optional setup. Add dated records, totals-only plans, one sourced recipe, portions and Undo. Read the result on all five surfaces. | Double-tap, force-close offline, reconnect, sign in on another device, edit and undo. One confirmed meal throughout, then none. An unrelated snack remains. |
| 2 · Trustworthy capture | Add SA aliases, product validation, private corrections, recent foods, description, Quick add, barcode and label entry. Run the [coverage panel](research.md#pilot-scorecard) alongside milestone 1. | Pap never resolves to papaya. Show what is missing for an unknown barcode. Complete a mixed meal with the camera disabled. |
| 3 · Recipes and groceries | Port the full meal setup, curated families, validated new recipes, Week and Month, pantry, shopping and shared grocery allowance. Run local AI trials separately. | Plan a vegetarian week, change a single dinner, preserve locked meals and log one portion. Reconcile a real shop once in Budget. |
| 4 · Personal workouts | Build multi-type weeks, time fitting, session preview, illustrated swaps, completion, optional actual sets and feedback. Can start after the shared records work. | One-day and mixed weeks work. Shortening today leaves next week untouched. A repeated completion counts once. |
| 5 · The rest of the approved day | Finish usual week, habits, tasks, notes, Budget, Savings, Mood & music, settings, reminders and setup review. Complete History and Growth comparisons. | Run a busy Tuesday, an overnight shift and an all-skipped registration. Reconcile every total with its source records. |
| 6 · Pilot and rollout | Compare reference screens on phones, test accessibility, privacy, migration, offline use, exports and support. Offer photo recognition only when its quality and cost checks pass. | Internal test → small opt-in SA group → wider release by flag. Pause on any data loss, cross-account exposure, duplicate money or unsafe recommendation. |

### First build tickets, in merge order

1. **Baseline and fixtures.** Pin design screenshots and route states. Add upgrade fixtures for legacy meal IDs, a partially synced week, a meal with missing macros and an ended habit. Record the staging migration version.
2. **Totals without targets.** Split food preferences from body inputs, support optional individual targets across SQL, Zod, state and planner sync. Test never-entered, declined, single-macro and fully configured accounts.
3. **Shared occurrences.** Add stable identity and idempotent save, edit and reversal with owner checks. Add replay tests for out-of-order writes, interrupted confirmation and a second device.
4. **Approved shell and lunch.** Port the visual tokens and navigation into Expo. Wire the actual diary, upcoming card, serving review and dated views to one store. Keep quick manual entry usable throughout.
5. **Walkthrough.** Demonstrate the same lunch and undo on real builds with networking disabled and restored. Compare rendering at normal and enlarged text sizes. Capture failures before adding more screens.

### Trade-offs to revisit together

- **Photo availability.** Launch with barcode, label review, type, recent and manual entry. Let the user attach a photo independently. Test automated plate recognition privately. If it is essential on day one, move its evaluation earlier and hold broad rollout until it passes.
- **Content before subscriptions.** Spend effort on local dishes, portion references and workout review. A paid data feed is worth considering only if it fixes measured misses and allows reliable historical records.
- **Pilot scope.** Proposed starting point is general adult wellness, manual money records and local reminders. Live bank connections, market quotes, remote coaching and medical programmes are separate decisions. Preserve existing journal, ritual, Yoga and supported connection paths during migration.

## Review and verification

The approved reference is the December 23 state of `deliverables/Luminary-daily-tracker-script.md` and `deliverables/luminary-plan-2026-12-15/preview/` in the original checkout. Use its `AGENTS.md`, `design-qa.md`, `src/Prototype.tsx` and selected studies. The [design fingerprint list](design.sha256) identifies the exact versions of 44 reference files relative to the original deliverables directory. These local files are outside the tracked base. Match the checksums before porting and resolve any differences against the latest approved walkthrough. The older December 14 design pack and August navigation notes are historical. [The screen contract](records.md) captures the selected behaviours on this branch.

At the base revision, the focused mobile suites passed 172 tests and the Meals backend suites passed 41. The [research log](research.md) distinguishes live data tests from source inspection and historical benchmarks. That planning run used local code and public food lookups.
