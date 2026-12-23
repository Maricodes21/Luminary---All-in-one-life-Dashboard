# One dated record across Luminary

[Production plan](README.md) · [Recommendation engines](engines.md)

## Port the approved experience

Keep React Native, Expo Router, the shared design system, Zustand, TanStack Query, Zod and Supabase. Port the interaction contracts into native screens. The browser preview supplies visual references, sample journeys and test cases. Its demo accounts, reset clock, sample prices, simulated camera and device frame stay in the preview.

Add a scoped theme to [the design system](../../packages/design-system) using paper `#fbf9f4`, pine `#0c3026`, muted green `#45594e`, sage `#e8ecdf`, lime `#dcfa55`, Manrope headings and Inter text from the approved CSS. Preserve native safe areas, back behaviour, keyboard and scrolling. Compare the sun/time arc, density, control placement, contrast and touch areas against the selected captures at phone widths. Keep legacy tokens available while both shells exist.

[Current tabs](<../../mobile/app/(tabs)/_layout.tsx>) are Today, Log, Growth and Profile. The new tabs are **Today · Plan · Trackers · Growth**. Move Profile to the avatar, keep return context and redirect old deep links. Use a route flag per migration. Retain earlier records and access to existing features while their entry points change.

## The connected day

```mermaid
flowchart TD
    A[Setup and Profile] --> B[Confirmed preferences and usual week]
    B --> C[Draft recipes, meal weeks and workouts]
    C -->|Review and save| D[Dated plans and occurrences]
    D --> E[Today, Plan and trackers]
    E -->|Confirm, edit or undo| F[Owner-scoped domain records]
    F --> E
    F --> G[History editors and Growth totals]
    G -->|Edit source record| F
    H[Budget allowance and recorded purchases] --> I[Shopping estimate]
    C --> I
    F -->|Confirmed grocery expense| H
    D --> J[Permission and quiet hours]
    J --> K[Local reminders]
```

**Example** — A saved recipe for two has a Tuesday lunch occurrence. Log one portion from Plan. The occurrence links to a single meal containing all its components and the accepted portion. Today collapses the lunch card, the diary shows the logged amount, Activity exposes the same editor and Growth counts Tuesday once. A second lunch item can be added explicitly. Undo of the first save removes its components together and leaves the separate item intact. Growth loses that day only when its final meal is removed.

## Approved screen contracts

| Screen | Production behaviour and owner | Acceptance example |
| --- | --- | --- |
| 01 Today | Live local time arc, stable tracker rows, Quick log and one useful next action. Use the selected tracker order and earliest unpaid bill. | A fresh account has no sample activity. A person can log R35 without leaving Today. |
| 02 Plan | Day and Week share the date. Collapse completed windows, preserve scroll position. Dated work exceptions override the usual week. | Move or shorten a session for one date. An overnight shift shows its continuation once. Unknown hours stay unknown. |
| 03 Trackers | Directory plus recent activity. History opens on Activity and keeps Trackers selected. | Editing a recent item returns to the same day and tracker. |
| 04 Meals | Chronological diary, one upcoming card, separate snacks, only confirmed totals. Show progress only for confirmed targets. | A missed breakfast reads “Not logged”. Correcting it at noon leaves lunch upcoming. Test provisional midpoint switching and the three-hour final window before fixing the defaults. |
| 05 Log a meal | All entry points use one draft preserving date, slot, chosen plan entry and components. Search, describe, scan, photo, recent, quick and manual use the same review. | On camera denial keep typed items. The planned Log action opens the existing record if already saved. |
| 06 Meal plan | Week by default, calendar month grouped by shopping week. Edit plan, Swap one occurrence, Log or review, shopping list and allowance. | Save a month crossing a week boundary without duplicating shopping or replacing already logged meals. |
| 07–08 Workouts | Selected-day card, View session, illustrated exercises and Mark workout done. One-page types, days and duration, then preview and save. | A later edit preserves completed duration and exercise snapshots. Both completion buttons address the same occurrence. |
| 09 Budget | Cash received less confirmed outflows. Subtract remaining unpaid bills separately for the forecast. Use integer cents and explicit ZAR. | R6,240 cash and R1,450 due gives R4,790 after bills. Pay R650 once, cash becomes R5,590 and after-bills stays R4,790. Undo restores both. Link a matched expense instead of charging again. |
| 10 Savings | A goal keeps its ID, starting balance and contributions. Transfers reference one budget transaction. Project contributions separately and show Stocks & ETFs allocation from entered holdings. | A R200 projected deposit changes no balances. A confirmed one increases savings and reduces cash once. A goal rename preserves History. No simulated quotes in production. |
| 11 Habits | Editable windows, recurring weekdays, checks, quantities, time, reading progress and individual Week/Month calendars. Journal is available as a habit. | Ending today removes today's and future prompts and retains all check-offs. Keep a dated schedule snapshot so past denominators stay stable. |
| 12 Tasks & notes | Quick capture plus dedicated To-dos and Notes. Due date drives Plan, completion date drives History. Keep the note body in its editor. | Editing a reminder preserves the task ID. Turning off to-do reminders leaves individual choices intact. |
| 13 Mood & music | Five one-tap moods, More, custom labels and optional detail. Timestamp each check-in. Keep listening independent and attributed. | Editing mood from Activity changes the same event. Music never creates a mood or enters model prompts. |
| 14 Growth | Default to the last complete month. Week, Month and 3 months, equal elapsed comparisons and drill-down to dated records. | Two workouts on Tuesday count as two sessions. Two meals on Tuesday count as one logged day. Savings sums contributions. Habits count completed due occurrences over due occurrences, excluding future and unscheduled ones. Distinguish skips. |
| 15 History | Date-first Activity, filtered dots, newest first, search and period lists. Open each tracker’s editor without an Add button. | A backdated correction moves the entry and updates both dates. Show no note body or private mood detail in shared summaries. |
| 16 Profile | Identity, tracker preferences, appearance, formats, Today detail, connections, reminders, export and support. | Switch kcal/kJ or R/ZAR without changing source values. Export only the active account. Return to the originating route. |
| 17 Registration | Supabase sign-up/sign-in and resume. Optional name → usual week → Meals → Workouts → Habits → Budget → review confirmed sections → Today. Tracker ordering lives in Profile. | Skip all goes directly to Today. Cancel retains a confirmed answer. Applying review twice creates one set of routines, unpaid bills and goal. Expected income adds no cash. |

## Storage and changes to make

**Names below describe proposed extensions.** Verify the hosted migration ledger first. Use append-only SQL and generated types. Keep existing tables as owners where possible.

| Existing point | Change | Failure to cover |
| --- | --- | --- |
| [Profiles and schedule blocks](../../supabase/migrations/20260823143000_persistent_personalization_core.sql) | Add resumable setup drafts with per-section status and a finalization key. Store effective weekly patterns, overnight day offset, confirmed off days, unassigned shifts and dated exceptions. Defaults apply to new drafts. | Changing work hours must never silently move a saved lunch, workout or habit. |
| [Meal state](../../mobile/stores/useMealsStore.ts), [bootstrap](../../mobile/hooks/useMealsBootstrap.ts), [plans and foods](../../supabase/migrations/20260713192430_personalized_meals.sql) | Use the account-scoped meal store as sole writer. Preserve legacy import markers. Add optional plan targets, period grouping, scheduled time, stable occurrence link on meals and recipe revisions. Keep food provenance where permitted. | Current sync reads the last target and throws when absent. Current compatibility fallback can omit components on older schemas. Verify component round trip before activating the new editor. |
| [Workout plans](../../supabase/migrations/0007_production_modules.sql), [workout logs](../../supabase/migrations/0006_phase3_and_4_schema.sql), [local store](../../mobile/stores/useProductionStore.ts) | Introduce dated session children with category per session. Add stable session reference to completions, optional set history and immutable completed prescription. Migrate JSON days and retain legacy category reads during transition. | The current local duplicate guard only covers guided IDs. Prove manual completion, guided completion and remote imports converge without merging distinct same-day sessions. |
| [Budget, goals and bills](../../supabase/migrations/0006_phase3_and_4_schema.sql), [budget profile](../../supabase/migrations/0008_content_sources_profile_money.sql) | One allowance per effective period, dated bill occurrences, linked transfer/expense entries, price observations and goal allocations. Use a transaction for posting and matching. | A bill matched to an expense survives undo of the match without deleting that expense. Never post a draft shopping estimate. |
| [Habits and mood](../../supabase/migrations/0001_initial_schema.sql), [Growth](../../mobile/hooks/useGrowth.ts) | Keep habit lifecycle and pauses. Add missing task, note and reminder fields behind dedicated repositories. Derive a common read view from dated facts. | Current Growth uses sets of workout dates. Change workout aggregation to deduplicated log IDs while retaining distinct dates for meals. |
| [Notifications](../../mobile/lib/notifications.ts) | Expand the evening reminder into per-occurrence local schedules with tracker switches and one quiet window. Cancel on edit, completion, sign-out or permission change. | Ask at first reminder request, support denial and overnight quiet hours. Keep the in-app item. Test actual delivery and deep links on both platforms. |

### Write and migration rules

- Each user action gets a client UUID and an owner. Keep local date, timezone, actual timestamp, revision and optional occurrence ID. Identify a recurring slot by series and original occurrence, even after moving it. Preserve completed dates across travel.
- A save writes the domain record and pending mutation atomically in the local repository. Test interrupted writes. If existing AsyncStorage cannot meet this guarantee, use a transactional local store for records and outbox, leaving Zustand for UI. Retry with the same operation ID. On the server, enforce unique owner/operation and one active completion per planned occurrence, allowing distinct ad hoc logs. Verify ownership in every parent and child relation.
- Undo references the original operation. Record a reversal or tombstone until all clients acknowledge it. Protect against stale edits with a revision check. On conflict, reload and show the newer version before replacing it. Use one transactional server operation for interdependent writes. Rebuild projections after a commit and after replay.
- Check [legacy meal import](../../mobile/lib/meals/legacyMigration.ts), [the offline queue](../../mobile/lib/offlineQueue.ts) and each store separately. A local queue entry is insufficient proof of server sync. Map old IDs to stable UUIDs once per owner. Quarantine ambiguous ownership. Test A → sign out → B → A on a shared phone.
- Expand schema first, rehearse backfills twice on an anonymised staging copy, compare counts and totals per owner/day, test two-user RLS including attempted cross-owner references and verify backup restore. Switch reads per flag after parity. Roll back the flag and preserve newer data and pending writes. Retire old fields only after old clients are accounted for.
- The first release can use [local Expo reminders](https://docs.expo.dev/versions/latest/sdk/notifications/). Add remote push only for a defined server-originated event, with opt-in, token rotation, deduplication and generic lock-screen wording. Recheck support against the pinned Expo version. Never send meal photos, amounts or private notes in notification payloads.

### Release checks

Test Android and iOS development builds and the existing web preview. Cover clean install, upgrade, large text, screen reader, reduced motion, denied camera and notifications, poor connectivity, account changes, stale provider data, clock rollover and deletion/export. Use synthetic logs for telemetry tests. Measure save latency, retry failures, unresolved lookups and duplicate counts without raw meal text or images. Keep test and production credentials separate. Review data minimisation, sensitive fields, retention and cross-border processing against [South Africa’s POPIA](https://www.gov.za/documents/protection-personal-information-act) before a hosted pilot.
