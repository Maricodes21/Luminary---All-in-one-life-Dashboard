# Luminary mobile design and engineering review

**Scope** · Expo app on `develop`, measured against the December 15 connected prototype and the later decisions on Plan, Habits, listening and Notes. The review followed setup, daily use, correction and return visits in a mobile browser using synthetic accounts in Africa/Johannesburg.

The main change is visible in Plan. A person starting work can now see their lunch and 15:00 task together, log the portion, then tick off a habit during their commute. The day and week use the same records. Today keeps its dashboard layout.

| Plan during work | Daily target preview | Tasks and Notes at 320 px | Today after a mood edit |
| --- | --- | --- | --- |
| ![Work, lunch, task and commute in Plan](review/planmixed.png) | ![Lean bulk preview with maintenance, adjustment and daily macros](review/goals.png) | ![Combined task and note list](review/taskmini.png) | ![Listening card with an editable mood](review/listening.png) |

These are screenshots of the running app with test data. The goal preview shows an unconfirmed choice.

## Findings and changes

High priority covers data integrity, privacy, blocked actions and misleading results. Medium priority covers navigation, discoverability and visual hierarchy.

| Priority | What could go wrong | Change and verification |
| --- | --- | --- |
| High | A planned recipe could appear twice in Meals. Logging from a second entry point could look like a second meal. | One planned portion card uses the plan entry ID. The [browser test](../../mobile/scripts/test-planned-lunch-web.cjs) verifies one card, rapid double confirmation, failed writes, reload, reconnect, second session and offline undo. The unrelated snack survives. |
| High | A lean bulk and a larger surplus were indistinguishable. A recipe serving could be mistaken for a day’s intake. | The [estimator](../../mobile/lib/targetEstimate.ts) previews BMI, maintenance, adjustment and daily macros. The user applies the estimate explicitly. Servings describe portions made by each recipe. Logging confirms how much was eaten. Tests cover all four goals, invalid measurements and an underweight deficit. |
| High | After editing a nutrition profile, saving its parent preferences screen could undo the newly chosen weight goal. | The form now picks up the profile’s latest goal, estimate and prep time while retaining draft servings and exclusions. The regression test changed two servings to three, switched from weight loss to a lean bulk, chose 45 minutes and saved both screens. It verified all three changes and 2,363 kcal in saved preferences. |
| High | Changing meal preferences could discard an existing ingredient exclusion. | [Meal settings](../../mobile/lib/trackerPreferences.ts) combine saved restrictions and guided choices. Unresolved exclusions block personalised suggestions. This is a filter and cannot verify ingredients or cross-contact for a specific product. |
| High | Paying a bill could appear to reduce spending money twice. A single bill field excluded most household budgets. | Setup and Budget support multiple named monthly bills, nine categories and due dates. The [ledger](../../mobile/lib/budgetLedger.ts) distinguishes paid and pending bills. With R6,000 received and bills of R650 and R250, the balance after bills stays R5,100 after recording the first payment. Short months and earlier single-bill drafts have tests. |
| High | Spotify asked returning users to reconnect. Reusing a device-wide grant could expose listening history to a different Luminary account. | [Session handling](../../mobile/lib/spotify.ts) restores only the signed-in account, reuses a valid refresh token, and clears rejected grants. Tests use a simulated OAuth provider across tab closes and time changes. Old credentials without an owner are ignored. |
| Medium | Plan separated activities by tracker, so seeing the workday required several visits. A habit could disappear on a day off. | [Plan](../../mobile/app/(tabs)/plan.tsx) uses a seven-day strip and expandable windows. The [agenda](../../mobile/lib/agenda.ts) groups scheduled meals, workouts, dated tasks, habits, bills and manual goals for today. Completed records remain accessible. A night shift carries into the next date. |
| Medium | Work hours and habit times could disagree. Creating a custom habit was hard to discover. | Habits → Edit windows shares work hours with setup. Default windows are Morning, Afternoon and Evening. A user can create, rename or resize a window and choose it under Pick habits or Add your own. Move assigned habits before removing a window. |
| Medium | Separate journal, note and task actions competed for attention. Small screens squeezed task titles. | Today → Tasks and Notes opens the combined view with Tasks and Notes as separate filters. Each task has a separate checkbox and edit target. History shows note titles without body text. Journal shortcuts are hidden, and existing entries and evening check-in remain available. |
| Medium | Mood and listening gave users two places to look for the same check-in. | Today → Mood & music → Edit mood works with or without Spotify. A manual mood stays independent of listening tags. The test changes Joyful to Focused from Today. |
| Medium | Free-form entry, sample habits, clipped choices and crowded History filters added friction. | New accounts start without sample habits or a hard-coded name. Searchable lists handle measurements and times. Dietary options wrap, settings rows toggle their switches, History has compact controls and Today resets its filters. |

### Rules shared across screens

- **Windows.** [Window assignment](../../mobile/lib/dayWindows.ts) honours the habit’s selected window. For timed entries, working hours take priority over overlapping custom windows, then the defaults. Unmatched items go to Any time. Work comes from the schedule, with overrides for a weekday or a specific date. A separate employment question is unnecessary.
- **Record identity.** A logged plan entry replaces the pending row in Plan. Today, Plan, Meals, History and Growth read the same meal log. Undo removes the log and restores the pending row. A meal logged separately remains independent.
- **Nutrition.** Guided setup saves the chosen goal and daily targets. The separate nutrition profile can save measurements. Both surplus goals map to the existing gain category for recipe selection. Tracker preferences keep the distinction and the chosen daily totals.
- **Storage.** The PWA uses account-specific encrypted IndexedDB records with a non-exportable Web Crypto key. Native builds use SecureStore. Same-origin scripts can still access the web session. Disconnect and explicit sign-out clear the connection. Clearing browser data, changing browser profiles, revocation or [Spotify refresh expiry](https://developer.spotify.com/blog/2026-06-18-refresh-token-expiration) can require consent again.

### How the four estimates differ

The [calculation](../../mobile/lib/nutrition.ts) estimates energy use from weight, height, age, sex and activity using Mifflin–St Jeor. BMI is a [screening measure](https://www.cdc.gov/bmi/adult-calculator/). It blocks a deficit below 18.5. The estimate is for adults aged 20+ outside pregnancy and breastfeeding. Manual targets and totals-only tracking remain available.

| Choice | Product default per day | Example at 2,250 kcal maintenance |
| --- | --- | --- |
| Lose weight | Up to 350 kcal below maintenance, subject to the estimator limits | 1,900 kcal |
| Maintain weight | No adjustment | 2,250 kcal |
| Gain muscle · lean bulk | 5% above maintenance, capped at 200 extra kcal | 2,363 kcal |
| Gain weight · bulk | 300 extra kcal | 2,550 kcal |

The example uses a synthetic 30-year-old female profile, 170 cm, 70 kg, moderately active. These are editable estimates. The surplus options reflect the distinction studied in [resistance training research](https://pubmed.ncbi.nlm.nih.gov/37914977/) and the lower end of [NHS guidance on gradual weight gain](https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/). They do not predict the composition or rate of weight gain.

## Daily windows and meal times

Work hours come from onboarding and dated overrides. Habits and Plan show each named window even when empty. In the browser test we renamed an empty Afternoon window to After lunch, added Wind down, then started a habit from that window in Plan. A saved lunch time of 11:06 moved the planned entry into Morning and survived reload.

Choose **Meal times** while building a plan, or open **Plan options** on a saved plan. These optional times repeat daily. Plan, Today, Meals and native reminder scheduling read the same preferences. For a meal in a work shift, Work takes precedence. A late shift carries into the following day.

The meal preview and daily cards remove one entry at a time. The browser test removed one of two snacks, reloaded the plan and confirmed the second snack and an unrelated diary entry were still present. The shopping list combines duplicate ingredients into one checkbox and shows separate amounts for measures such as grams and cans.

## Verification and remaining risk

- TypeScript and Expo lint passed. The six automated suites passed 266 tests covering content and routines (89), meals (110), auth (13), forms (8), backend meal contracts (43) and the meal gateway (3).
- The exported browser app passed the signed-in journeys above plus monthly meal planning, a mixed workout, grocery spending, a savings contribution and editing a custom schedule. The server fixture simulates interrupted writes. It does not use real customer accounts.
- The layout sweep passed 21 routes at 320 × 690 and 390 × 844. It checks horizontal bounds, obvious empty button names, targets smaller than 24 CSS pixels and runtime errors. It does not certify accessibility. The screenshots above cover populated states in addition to the route sweep.

**Before wider rollout**, repeat sign-in and account switching with staging accounts, test a real Spotify callback from an installed PWA, and repeat offline log and undo across two physical devices. Check TalkBack and VoiceOver focus order, larger text, the keyboard over bottom sheets, camera permissions, local notifications and installation on iOS and Android. The browser run does not cover signed native packages. Budget, savings, tasks, notes and mood still rely on device-local records. A returning user on a different phone should not assume those records have transferred.

### Repeat the review

Follow the [fixture setup](README.md#run-the-test-builds) with a local backend URL and a dummy Spotify client ID. Run the two browser checks separately against the same web export. The second starts with fresh data. Set `LUMINARY_QA_PHOTOS` to an existing output directory for optional screenshots.

```sh
node mobile/scripts/test-planned-lunch-web.cjs --pilot --schedule --setup --spotify
node mobile/scripts/test-planned-lunch-web.cjs --layout
```
