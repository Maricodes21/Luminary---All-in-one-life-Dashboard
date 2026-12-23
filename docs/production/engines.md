# How Luminary turns preferences into useful suggestions

[Production plan](README.md) · [Sources and test design](research.md)

## 1 · One food pipeline for every input

A barcode identifies a product. A photo suggests what might be on the plate. A text description can supply quantities and preparation. Each route should return the same editable draft and show which facts are uncertain.

| Input | First action | When uncertain |
| --- | --- | --- |
| Search or description | Parse components, counts, brands and preparation. Search recent confirmed foods, the SA index and appropriate composition or branded sources. | Keep the original words. Show up to three distinct alternatives, ask one useful question and allow manual entry. |
| Barcode | Use the existing Expo camera, retain leading zeros, validate the supported GTIN format and check digit. Handle UPC-E through a tested expansion. Match the returned code and display variant, pack and basis. | Separate missing product, timeout and incomplete record. Offer a label photo or manual panel. Never replace a failed scan with a similar brand automatically. |
| Nutrition label | On-device OCR where supported. Extract headings, serving mass or volume, energy, protein, carbohydrate, fat and any available extras. Recognise decimal commas, kJ, per 100 g, per 100 ml and per serving. | Show the captured panel alongside parsed values. Flag inconsistent columns and ask the person to check the pack. Store a private correction after confirmation. |
| Plate photo | Let the user add context such as “half the rice, no sauce”. An optional vision model proposes visible components. Match each through the normal resolver. | Ask about the largest uncertainty first, e.g. rice portion, frying oil or dressing. Retake, delete, add a missing ingredient or switch to text without losing the date. |
| Recent, planned or Quick add | Load a frozen recipe/product revision or allow a name and energy only. Keep meal category editable. | Preserve unknown nutrients. Show partial totals, e.g. “Protein available for 2 of 3 items”. |

### Data the app needs

Extend [the existing provider contract](../../supabase/functions/_shared/meals/types.ts), [ranking](../../supabase/functions/_shared/meals/ranking.ts) and [mobile normalisation](../../mobile/lib/meals/searchNormalization.ts). Keep provider records separate and join eligible candidates in memory. A single screen can search several sources without creating a redistributed master database.

| Record | Required fields |
| --- | --- |
| Food identity | Stable internal ID where permitted, source and source ID, revision, locale, synonyms, generic or product, GTIN and brand where applicable, raw/cooked/drained state and edible portion. |
| Nutrient observation | Source URL, access date, licence/storage policy, verification state, basis quantity and unit, nutrient ID, value, unit and qualifier such as missing, trace or estimated. Keep original label energy and normalised display values. |
| Portion | Food revision, label, unit, quantity, measured grams or ml, density or yield reference where needed, source and uncertainty. A user's measured bowl is personal. |
| Accepted meal | Owner, date, slot, optional occurrence, entered portion and versioned component facts the licence allows retaining. Distinguish database, label transcription, manual and calculated. Keep estimated serving status separate from identity. |
| Price observation | Store or user source, date, pack quantity/unit, ZAR cents, optional sale expiry and rights. Keep nutrition and prices independent. |

**Start with a small ZA index.** Build a list from pilot searches and label checks. Seed pap variants, mielie meal, samp and beans, amasi/maas, chakalaka, vetkoek, bobotie, boerewors, biltong, local breads and common takeaway combinations. Have local reviewers confirm names and portion examples. Each entry needs licensed measurements, a permitted product label or a documented recipe calculation. An alias alone supplies no nutrients. Keep restaurant items tied to the correct chain, market, date and serving when published data can be used. Otherwise show a clearly marked approximation or component breakdown.

**Rank identity before completeness.** Reject wrong barcode, incompatible preparation, missing measurement basis or prohibited use. For generics, require word boundaries, singular/plural and curated synonyms. Prefer the primary food over dishes containing it. For products, favour exact variant and market. Then use trusted source, completeness, recency and the person's explicit prior selection as tie-breakers. Deduplicate equivalent records without averaging them. A verified UK food can still be the wrong result. Record whether the user chose, corrected or rejected a candidate. Promote private corrections only after separate consent, review and rights checks.

**Worked example.** For “one bowl of pap, two boiled eggs and chakalaka”, select cooked pap and ask for the bowl size or weight. Use a measured whole-egg portion, then ask whether the chakalaka is a packaged product or a homemade recipe. Offer to remember the bowl after confirmation. A packet of dry maize meal needs a dry quantity or documented cooked yield. If that is unavailable, let the person record the known items and label the rest unresolved. Never count an unresolved component as zero.

**Arithmetic.** Calculate each nutrient as `reported value × consumed amount / reference amount` in compatible units, then sum and round for display. A hypothetical label with 12 g protein per 100 g contributes 4.8 g for 40 g. A 250 ml portion of a per-100-ml drink scales by 2.5. Require a measured conversion before crossing mass and volume. Keep raw weights, cooked yield and drained amounts distinct. Use [4.184 kJ per kcal](https://www.fao.org/4/y4705e/y4705e12.htm) for display conversion. Compare like bases before flagging suspect energy. Keep original figures for review. Never silently “fix” them with a macro formula. Add fibre, sugars, sodium and other nutrients only when reported and defined consistently. Distinguish salt from sodium and available from total carbohydrate.

## 2 · Creating a new recipe, even with AI off

**Build a recipe composer first.** A catalogue supplies tested starting points. A recipe family defines allowed components, amounts, cooking steps and substitutions. Selecting different compatible components creates a new, reproducible recipe. With AI enabled, the model can propose a combination or explain it. The same checks apply to every path.

1. **Collect only relevant choices.** Use confirmed diet, foods to avoid, household servings, cooking time and optional targets. At planning time accept pantry, appliances, liked foods, method, slots and budget. Distinguish unanswered exclusions from explicitly none. Pause personalised generation for unconfirmed or unmapped exclusions, explain why and keep logging available. Treat avoidances as hard constraints. Never infer weight goals from training.
2. **Build the eligible pool.** Audit [current recipes](../../mobile/lib/meals/catalog.ts) and [social entries](../../mobile/lib/meals/socialCatalog.ts) for source rights, coherent steps, quantities, diet tags, instruction safety, food IDs and photos. Separate creator claims from calculated nutrients. Map compound ingredients, subingredients, synonyms and substitutions to reviewed exclusion rules. Unknown composition under a relevant restriction blocks that suggestion. Do not promise allergen safety or infer cross-contact from a photo.
3. **Generate candidates.** Start with reviewed families such as bowls, one-pan meals, wraps and oat breakfasts. Define required roles, valid ingredient IDs, allowed amounts per serving, method compatibility and timed instructions. Enumerate eligible choices locally. If the user asks for something new, a constrained model can select approved IDs, quantities and method IDs from that same pool. A new technique or unknown food stays a private draft pending review.
4. **Validate and calculate.** Check the schema, positive quantities, unit mappings, time, equipment, serving count, steps and references. Reject unlisted ingredients introduced in free text. Re-run exclusions after each substitution. Calculate nutrients from the component records, using matching cooked-state values or documented yield/retention when applicable. Divide the batch by its actual yield. Record uncertainty and the recipe revision. Do not publish incomplete recipes as fully calculated.
5. **Rank and review.** Prefer pantry use, taste, variety, feasible time, known whole-pack cost and confirmed targets. Explain the strongest reasons. Show the ingredient list, preparation, substitutions and per-serving breakdown. If nothing qualifies, state what blocked it and offer to change time, budget or method. Never relax an exclusion. Save a private recipe, add to a plan or log a portion as separate actions.

**Example of a new variation.** A vegetarian user avoiding dairy wants dinner for two in 25 minutes. A reviewed bowl family allows precooked rice, drained beans, vegetables and a checked dressing. The composer selects a compatible combination and scales its amounts for two. Switching to a different bean revises the recipe, nutrition and shopping list. If the dressing's subingredients are unknown, offer a checked alternative or pause. The diary starts with one portion. A saved week keeps its prior revision until the user applies the change.

### Planning and grocery costs

Extend [the seven-day planner](../../mobile/lib/meals/recommendations.ts) and [shopping list](../../mobile/lib/meals/shoppingList.ts). Keep target-free generation independent from body measurements. Build a month as linked weeks cropped to the requested dates, carrying forward leftovers and variety history. Fill the most constrained slots first. Lock logged, explicitly pinned and out-of-range occurrences. Penalise repetitive meals, large overages and waste. A bounded search can try substitutions before showing an incomplete or over-budget plan. Save only after review.

- Aggregate compatible ingredients by ID and unit. Subtract confirmed pantry quantities. Round purchases up to packs after combining recipes. Carry leftover packs forward. Two meals needing 350 g each, with 100 g in the pantry and 500 g packs, require two packs. Use user-entered or last confirmed prices with dates. With any missing prices, show a known subtotal and missing count.
- Match each shop date to its allowance period. Week/weekly uses that week's remaining amount. Week/monthly suggests the remaining balance divided by shopping trips left. Month/monthly reviews by week against one limit. Month/weekly checks each affected week independently. Label future balances planned. A plan-only opt-out preserves the shared allowance.
- Deductions happen on confirmed purchase. If R2,000 remains across four trips, suggest R500 for the next shop. An estimate of R420 leaves R80 within that suggestion and changes no balance. A confirmed R400 expense leaves R1,600 for the month.

## 3 · Workouts that fit the person

Use [the local movement library](../../mobile/lib/workoutPlanning.ts), [session editing](../../mobile/lib/workoutPlanEditing.ts), [guided workouts](../../mobile/lib/guidedWorkout.ts) and [visual manifest](../../mobile/lib/exerciseVisualManifest.ts). Keep the approved setup compact. Ask about equipment and experience at preview when they would change the result. Let people exclude a movement and choose their preferred alternatives.

| Approved goal | Selection rule | Evidence for next week |
| --- | --- | --- |
| Build strength | Select a reviewed strength template for available days and equipment, preserve comparable main movements and use compatible accessory slots. | Completed sets, reps, load, effort, skips and user preference. |
| Improve endurance | Use dedicated walk/run or cycling session blocks with warm-up, steady or interval work and cool-down. Do not treat multiple full rides as exercises inside a ride. | Actual duration, effort, completion and modality preference. |
| Stay consistent | Prefer familiar, low-setup sessions that fit the available window. Offer a shorter version for a busy day. | Sessions finished, shortened or rescheduled, with optional reason. |

**Weekly algorithm**

1. Read confirmed goal, selected Gym/Home/Cardio/Cycling types, dates and shared 20/30/35/45-minute duration. Support “My days vary”. Zero dated choices means an unscheduled draft. One date means one session. Keep legacy Yoga. Home is a location, so allow bodyweight and explicitly available kit. Add an explicit endurance goal instead of silently mapping it to energy.
2. Lock completed and pinned sessions. Distribute requested types over available dates. If there are more types than days, offer a rotation or let the person choose. Avoid stacking similar demanding sessions. Flag work conflicts without moving anything automatically.
3. Use a versioned library with modality, movement pattern, primary/secondary muscles, equipment alternatives versus combined requirements, level, impact, substitution group, instructions, visual and review status. Filter on availability, experience and exclusions before scoring. Apply identical constraints to swaps.
4. Fill a reviewed template within a time budget including warm-up, active time, rests, transitions and cool-down. Remove optional blocks first. If no feasible session exists, offer a safe reviewed alternative or ask for a different constraint. Keep a deterministic seed per draft so re-opening preview does not reshuffle it.
5. Preview the week with reasons and time totals. Save explicit occurrences. A one-off swap edits that session. Mark done writes a completion only. Optional detailed logging records actuals and perceived difficulty. Never infer prescribed weights were successfully lifted from a check mark.
6. Suggest changes only for future previews. With adequate repeated comparable feedback, advance one reviewed variable at a time. After missed, overly difficult or poorly tolerated sessions, suggest repeating, reducing or swapping. No automatic catch-up load. Stop recommendations for a reported painful movement and direct users to appropriate professional support. Have a qualified reviewer sign off templates, limits, text and illustrations before the pilot.

**Example.** A beginner chooses strength, Tuesday gym, Thursday home without equipment and Saturday cycling, 35 minutes each. Preview a gym strength template, a bodyweight session and a timed ride, totalling 105 minutes. If Tuesday is cut to 20 minutes, recompute the remaining blocks and show 90 minutes total. Keep Thursday, Saturday and next week's preferences. If a bike is unavailable, prompt for a change. A missed ride creates no completion.

## 4 · AI and failure boundaries

- **No new paid dependency.** Keep search, manual capture, planning, recipe composition, swaps and workout selection usable with AI disabled. No need for embeddings, a vector service or fine-tuning to address the observed gaps. Try indexed names, aliases and preparation rules first.
- **Private evaluation.** Compare deterministic parsing with the existing Ollama adapter in local mode on a controlled machine. Evaluate photo recognition separately. Local inference uses hardware, electricity and model-specific terms. A hosted Edge Function cannot assume access to someone's laptop. Keep the phone pilot functional without that machine.
- **Small, structured requests.** Use authenticated server actions for optional inference. Send only necessary IDs, meal text or a consented resized image stripped of metadata. No identity, listening, money, journal or unrelated body fields. Restrict outputs to a versioned schema, allowlisted IDs and bounded numbers. Validate again outside the model. AI cannot supply nutrient facts, verified labels, prices, safety clearances or write logs.
- **Time and cost.** Explicitly disable paid paths in pilot configuration, including web retrieval, and check that a secret cannot implicitly turn cloud mode back on. Enforce request limits, an outbound allowlist and a kill switch. Give an immediate fallback, let people cancel, discard stale responses and never overwrite edits. Delete transient images on success, failure and cancellation. Retained attachments need separate consent, private storage and deletion controls.
