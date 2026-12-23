# Food and workout data · Evidence and pilot tests

[Production plan](README.md) · [Implementation rules](engines.md)
Checked on 23 December 2026. Published vendor terms and availability can change. No account upgrade, new API key, purchase or model job was needed for this research.

## What similar products disclose

| Product | Publicly documented approach | Implication for Luminary |
| --- | --- | --- |
| [Cronometer](https://support.cronometer.com/hc/en-us/articles/55829140616212-Data-Sources) | Identifies NCCDB and USDA among composition sources and Nutritionix and USDA branded records for package data. | Show the source and distinguish detailed generic food composition from what a pack actually declares. |
| [MyFitnessPal Meal Scan](https://support.myfitnesspal.com/hc/en-us/articles/360045761612-How-to-use-the-Meal-Scanner) | Image recognition suggests foods in its database. People select items, search and adjust portions. | Retain control over each component and the portion before saving. |
| [MacroFactor](https://help.macrofactorapp.com/en/articles/258-ai-food-logging) | Supports photo plus description and editable amounts. Its [logging guide](https://help.macrofactorapp.com/en/articles/215-how-to-log-food-in-macrofactor) also covers barcodes and labels. | Use additional context to disambiguate a plate. A nutrition-label reader is a useful separate feature. |
| [Eat This Much](https://www.eatthismuch.com/meal-planner/) | Connects preferences, schedule and budget with meal plans and grocery lists. | Rank a whole week using pantry, pack costs and repetition, then support a one-meal change. |
| [Hevy Trainer](https://www.hevyapp.com/announcing-hevy-trainer/) | Describes algorithmic programming using goal, experience, equipment, frequency, available time and performance. | Build an auditable planner on the existing exercise catalogue. |
| [Fitbod](https://help.fitbod.me/hc/en-us/articles/43489509474455-How-does-Fitbod-choose-which-exercises-to-give-me) | Reports using goal fit, available equipment, recovery, variety and exercise feedback. | Capture explicit preferences, actual training and substitutions. Keep any recovery estimate transparent and optional. |

These are published descriptions. They do not establish which proprietary model, training dataset or vendor powers each app, or how well any would work on a South African plate.

## Source decisions and cost

| Source | Role and cost | Decision for this pilot |
| --- | --- | --- |
| [SAFOODS public search](https://safoods-apps.mrc.ac.za/) and [SAMRC product list](https://safoods.mrc.ac.za/products.html) | Local composition and household quantities. SAMRC lists the 2024 composition and quantities tables at R1,000 each retail. The public lookup carries a non-commercial restriction. | Highest-priority local licensing enquiry. Retail price does not establish permission to embed, redistribute, cache or derive app data. No scraping or import. Ask about commercial mobile use, derived recipes, offline storage, redistribution, updates and attribution before buying. |
| [UK CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) | Existing offline projection, 2,887 rows. [Source notes](../../supabase/functions/_shared/meals/data/README.md) describe food codes and the limited four-nutrient projection. | Keep as an international generic fallback. Preserve attribution, check third-party exclusions and version each import. Add further columns only after reviewing definitions and qualifiers. |
| [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) | Public domain with free API key and default 1,000 requests per hour per IP. | Use suitable composition entries for ingredients and explicitly distinguish branded data. Keep the key server-side. Cache permitted results and use offline fallback. A US product is not proof of the ZA formulation. |
| [Open Food Facts usage conditions](https://support.openfoodfacts.org/help/en-gb/12-api-data-reuse/94-are-there-conditions-to-use-the-api) | No paid subscription needed. ODbL attribution and share-alike conditions apply. Custom User-Agent and rate limits matter. | Exact-code lookup behind a separate adapter. Add the required app identifier to existing requests, throttle, display attribution and review any stored, combined or exported data before release. Treat images separately. Isolation alone does not settle licence obligations. |
| Private label observations and original recipes | No external query fee. Requires local reviewers, verified packs, weighed preparations, source records and ongoing correction. | First-party ZA coverage. Start with opt-in corrections and reviewed original dishes. Keep private entries private by default. Seek direct manufacturer feeds with explicit reuse rights. Never train on the diary by default. |
| [Google ML Kit](https://developers.google.com/ml-kit/guides) | Free mobile SDK with on-device text recognition. Native integration and device testing take engineering time. | Keep Expo Camera for codes. Trial OCR on Android/iOS in a compatible native build. Provide ordinary text entry on unsupported devices and web. OCR quality still needs measurement. |
| [Ollama local](https://docs.ollama.com/faq) and [hosted pricing](https://ollama.com/pricing) | Local compute requires hardware and electricity. Hosted use has limits and may incur charges. Model terms vary. | Only evaluate locally on available hardware initially. No assumption that a free cloud account can run the historical model or that testers have a local server. |
| [fatsecret localisation](https://platform.fatsecret.com/docs/guides/localization), [free tier](https://platform.fatsecret.com/upgrade-account), [storage rules](https://platform.fatsecret.com/docs/guides/storable-data) | ZA is listed for regional access. Premier Free describes US data. Storage rules restrict caching outside specified fields. | Candidate for a later matched trial. Get a ZA quote and written confirmation of allowed historical nutrient snapshots, export and offline use first. No assumed free ZA feed. |
| [Edamam recipe API](https://developer.edamam.com/edamam-recipe-api) | Public web recipes generally link out for instructions. Owned content and caching rights vary by plan. | Defer. Offline cooking steps, in-app adaptation and durable snapshots favour original reviewed recipes. |
| [wger](https://github.com/wger-project/wger#license) | Exercise data use Creative Commons licences per entry. Software licensing is separate. | Optional gap filler. Check attribution, adaptations and individual media rights. The current 187 movements and [bundled stills](../../mobile/assets/exercises) are the first review set. |
| [ACSM resistance training guidance](https://acsm.org/resistance-training-guidelines-update-2026/) and [WHO activity guidance](https://www.who.int/europe/news-room/fact-sheets/item/physical-activity) | Public guidance for reviewing training principles. | Use to brief a qualified reviewer. Have them validate modality-specific templates and progression bounds. These publications do not validate Luminary's generator. |

**Cost guardrail.** Target R0 in additional recurring data and model fees during the pilot. Existing hosting, bandwidth, storage, hardware, professional review, devices and store distribution still need a budget. [The gateway](../../supabase/functions/meals-api/index.ts) has a default USD 25 monthly breaker and [AI configuration](../../supabase/functions/_shared/meals/ai.ts) can select cloud mode when a key exists. This is code behaviour, not evidence of actual billing or deployed configuration. Explicitly choose disabled mode in the free pilot, turn off paid web retrieval, verify egress and test provider failure. Use local mode only in the controlled evaluation environment.

## What ran

From the branch root with Node 24 and repository dependencies installed, run the following commands. The last command optionally queries Open Food Facts for the eight public codes, once each. The rest need no paid account.

```powershell
node --test mobile/scripts/run-meals-tests.cjs mobile/scripts/run-content-tests.cjs
npm run test:meals:backend
node docs/production/probe.cjs
node docs/production/probe.cjs --live-off
```

**Base revision dd0013b.** 172 mobile helper tests and 41 backend contract/schema tests passed. The probe exercises selected library functions. It does not sign in, invoke a deployed Supabase function, use a phone camera or measure the final UI ranking.

### Eight South African product lookups

Retail listings or promotion lists supplied test identifiers. The [probe](probe.cjs) used the existing Open Food Facts provider and mobile normalisation with a custom identifier and a reduced field list. Results below derived from [Open Food Facts contributors](https://world.openfoodfacts.org/) under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Values may change as products are edited.

| Product and code source | GTIN | Returned a candidate | Difference in energy fields |
| --- | --- | --- | --- |
| [Jungle Oats 1 kg](https://www.dischem.co.za/jungle-oats-1kg-558) | 6001275000003 | Yes | 0.09% |
| [KOO baked beans 410 g](https://www.pnphome.co.za/koo-baked-beans-in-tomato-sauce-410g/p/000000000000373033_EA) | 6009522300586 | Yes | 6.95% |
| [Ouma chunky buttermilk rusks 500 g](https://www.pnp.co.za/ouma-chunky-buttermilk-rusks-500g/p/000000000000544830_EA) | 6001069600822 | Yes | 5.57% |
| [All Gold tomato sauce 700 ml](https://www.termsconditions.co.za/content/dam/ShopriteGroup/Terms/PDFS/ALL%20GOLD%20VULA%20IFLAVA%20TERMS%20%26%20CONDITIONS.pdf#page=3) | 60019578 | Yes | 8.64% |
| [Bokomo ProNutro original 750 g](https://www.pnp.co.za/bokomo-pronutro-wheat-free-original-750g/p/000000000000200300_EA) | 6001021064525 | Yes, pack size absent | 4.93% |
| [Woolworths full cream milk 1 L](https://www.woolworths.co.za/prod/_/A-6009171079987) | 6009171079987 | Yes, pack size absent | 2.16% |
| [White Star super maize meal 1 kg](https://www.pnp.co.za/white-star-super-maize-meal-1kg/p/000000000000233410_EA) | 6001571015589 | No | — |
| [Albany Everyday thick sliced white bread 700 g](https://www.pnp.co.za/albany-everyday-thick-sliced-white-bread-700g/p/000000000000774569_EA) | 6009518602540 | No | — |

Six codes matched and produced a mobile candidate. For the same reported 100-unit basis, compute `100 × abs(kJ / (4.184 × kcal) − 1)` using the [FAO conversion](https://www.fao.org/4/y4705e/y4705e12.htm). Three exceeded a proposed 5% review threshold. Different energy conventions, rounding, formulation changes or transcription could contribute. This checks internal consistency only. It cannot identify which value is correct. The eight deliberately chosen products cannot establish market coverage or nutritional accuracy.

### Local library results

- Both CoFID paths missed “maize porridge”, “boerewors”, “biltong”, “chakalaka”, “amasi”, “samp and beans”, “bobotie” and “vetkoek”. The gateway's isolated CoFID path led with papadums for “pap”, egg noodles for “boiled egg” and buckwheat groats for “oats”. The offline path returned no pap, listed whole boiled eggs third and put porridge oats first. Test full merged results separately.
- Applying [isRecipeAllowed](../../mobile/lib/meals/recommendations.ts) to 108 entries gave the following eligible counts under its current time and tag rules. Slow-cooker entries count preparation time only. These are catalogue matches, not independently reviewed nutrition or evidence of dietary safety.

| Filter | Breakfast | Lunch | Dinner | Snack |
| --- | ---: | ---: | ---: | ---: |
| 30 min | 17 | 21 | 4 | 20 |
| Vegetarian, 30 min | 15 | 4 | 0 | 15 |
| Vegetarian plus dairy exclusion, 30 min | 3 | 3 | 0 | 5 |
| Vegan stress case, 20 min | 0 | 0 | 0 | 3 |

- The [workout generator](../../mobile/lib/workoutPlanning.ts) returned two sessions for each one-day, 20-minute beginner request in gym, calisthenics, cardio, cycling and yoga. It clamps counts to 2–6 and uses a date-based progression cycle. This test concerns the generator, not every UI path.
- The [July vision report](../benchmarks/meal-vision-2026-07-14.md) records ingredient F1 of 63.70%, 19/20 successful requests and 75.3 seconds p95 for the Gemma cloud trial. This is an earlier Nutrition5k run, not a new SA evaluation. It measured ingredient recognition, not portion or energy error. The comparison model was blocked by subscription access. No current cloud availability was assumed.

## Pilot scorecard

Proposed product gates for review, not measured results or clinical standards. Freeze a held-out set before tuning. Report numerators, denominators, abstentions, failures, medians and tail results by category. Keep product variants and photos of the same meal together when splitting data.

| Test | Reference and measurement | Proposed release decision |
| --- | --- | --- |
| 100 packaged items | 20 each from Checkers/Shoprite, Pick n Pay, Woolworths, SPAR and independent shops. Mix private labels, common brands, drinks, varied pack sizes and dry staples. Photograph front, barcode, panel and date with permission. Double-transcribe. | Aim for ≥85 exact variant matches out of 100 and zero silently wrong substitutions. Report label agreement separately for energy, protein, carbohydrate and fat. Review unit conflicts, missing fields and every >5% energy discrepancy. |
| 100 text prompts | 40 local dishes, 20 generics, 20 branded and 20 mixed descriptions. Include spelling variants, measurements and cooking state. Pre-label valid matches and queries needing clarification. | Aim for ≥90% top-three recall on resolvable queries. Report top-one, wrong high-confidence matches and clarification rate. No pap/papaya or dry/cooked substitution accepted. |
| 40 labelled plates and 30 panels | Weigh ingredients and cooked yields, record oil and portions. Use two views for selected dishes, mixed plates and poor lighting. Compare manual search, text, photo and photo plus text on matched examples. | Measure ingredient F1, absolute kcal error, median percentage error on nonzero meals, protein error in grams, p95 latency, correction taps and time to confirm. Promote vision only if reviewed entries are at least as accurate as manual lookup and faster to finish. Keep fallback visible throughout. |
| 24 household profiles | Cross the approved dietary options, explicit none, unknown and compound exclusions, 1–4 servings, time limits, missing prices and all four period combinations. Include no feasible solution. | Zero known exclusion breaches or unchecked ingredients presented as suitable. Require three distinct dinner options per supported core profile before promising variety. Recompute every tested recipe and pack count independently. |
| Workout matrix | Three goals × four types × four durations × three levels, plus mixed weeks, zero/one/seven days, unavailable kit, prior pain reports, swaps and missed sessions. Review sample plans with a qualified trainer. | All 144 core cases obey equipment, timing, exclusions and dates or explain infeasibility. No fabricated performance or duplicate completion. Human review required before publication. |
| Persistence | Repeat each core write online, offline, after restart, after login change and on a second device. Test undo before and after sync. | Zero cross-account records, lost confirmed events or duplicate postings. All projections reconcile with the underlying records. |

**Buying decision.** If a gap persists after aliases, curated content and label fallback, compare a licensed ZA trial with the same holdout. Require an improvement worth paying for, provisionally at least 10 additional exact matches per 100 or a material reduction in correction time at equal accuracy. Calculate monthly cost per additional correct log using the actual quote, market fees, usage and exchange rate. Reject any option without compatible retention rights. Agree a rand cap with Mari before enabling spend.
