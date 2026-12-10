# Meal assistant preview

## What to try

Open **Meals → Describe a meal** and enter a description such as “150 g boiled broccoli, 200 g cooked rice, no cheese.” **Use AI to identify foods** sends the description to the configured Luminary model gateway. **Review ingredients** also works with the local parser. Review exclusions, choose the matching food record and enter or adjust the portion. Find matches for all foods searches the bundled CoFID catalogue and the configured food providers. Save only after reviewing each food.

Calories, protein, carbs and fat come from the chosen record and scale with the portion. For a food measured in cups whose record only provides grams, enter the weight from a scale or label. Unknown macros can stay blank. If an ingredient has no usable record or label, its calories remain unresolved and the subtotal is labelled accordingly. The bundled data represents generic foods, so use the product's label when it differs. [UK CoFID source and release](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid)

Open **Meals → Recipe ideas** to change your meal type, cooking method, time, pantry items or priority. Saved dietary preferences, allergies and exclusions filter the catalogue locally. You can cycle through the matches, hide an idea or open its recipe and adjust servings. Optional AI reordering receives recipe IDs, names, times, protein and pantry match counts from the filtered list. The app keeps each recipe's ingredients, instructions and nutrition tied to its catalogue record.

## Run on the same Windows PC

Ollama runs at `127.0.0.1:11437` using the models in `D:\AI\Luminary`. Start it if it is stopped, then start the meal gateway in another PowerShell window. Use the same test Supabase project as the app. The publishable key is adequate for session verification.

```powershell
./tools/luminary/start-local-ollama.ps1
```

```powershell
$env:LUMINARY_SUPABASE_URL = 'https://your-test-project.supabase.co'
$env:LUMINARY_SUPABASE_PUBLISHABLE_KEY = 'your-public-project-key'
node tools/luminary/meal-ai-gateway.cjs
```

Gemma 4 E2B is the configured default. Preload it before the first interactive test if it has been idle.

```powershell
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:11437/api/generate' -ContentType 'application/json' -Body '{"model":"gemma4:e2b","keep_alive":"10m"}' -TimeoutSec 120
```

Start the app from a third shell and sign in to the configured test account.

```powershell
$env:EXPO_PUBLIC_LUMINARY_MEALS_AI_URL = 'http://127.0.0.1:11438'
npm run web
```

The gateway validates the user's Supabase session and accepts the two meal operations. `LUMINARY_MEALS_TESTER_IDS` can limit an internet-accessible test endpoint to a comma-separated set of Supabase user IDs. The original catalogue search stays available if the gateway is absent. To use live catalogue-only lookup as well as the bundled records, deploy the updated `meals-api` Edge Function to the test project.

## Mobile testing from GitHub Pages

1. Decide which Supabase test project and accounts the Pages build will use. Start the meal gateway against that project.
2. Make the gateway reachable through your HTTPS reverse proxy. Forward the two meal routes to `127.0.0.1:11438`. Add the site's exact origin to `LUMINARY_MEALS_ORIGINS`, for example `https://your-account.github.io`. Keep Ollama on loopback.
3. Set the Actions repository variable `EXPO_PUBLIC_LUMINARY_MEALS_AI_URL` to the HTTPS gateway base URL. The existing Pages workflow embeds the URL during export and runs meal and gateway tests before deployment.
4. Open the Pages site on the phone, sign in and try Describe a meal and Recipe ideas. The phone uses the HTTPS gateway to reach the PC. The PC and gateway need to be running when a tester uses AI.

GitHub Pages hosts the mobile web build. Expo embeds public environment variables in that build, so only the gateway URL belongs there. The gateway authenticates each request. A native Expo build can use the same HTTPS URL. A phone's loopback address points to the phone itself. [GitHub Pages hosting](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Expo environment variables](https://docs.expo.dev/guides/environment-variables/) · [Browser local network access](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Local_network_access)

Without the gateway variable, a Pages build can still test ingredient review, nutrition, recipe ideas and portion logging. With the variable, the AI buttons also appear.

On a backend without the meal provenance migration, the app syncs the meal and its nutrition totals. The ingredient breakdown stays in the browser that saved it.
