# Meal assistant preview

## What to try

Open **Log → Meals → Log a meal → Enter details**, then open **Fill from a description**. Enter “150 g boiled broccoli” and choose **Fill meal details**. The app looks up the food in the catalogue and offers choices where the description is ambiguous. Review the portion and nutrition in the same form before saving. You can still enter the details or use **Build from ingredients** when a match is missing.

Calories, protein, carbs and fat come from the chosen record and scale with the portion. For a food measured in cups whose record only provides grams, enter the weight from a scale or label. Use the product label when it differs from the catalogue estimate. [UK CoFID source and release](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid)

Open **Meals → Plan → New plan** to create a draft while a saved week is visible. **More options** includes an optional AI ranking of eligible recipes. Preview the days and select **Use this plan** to save it.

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

Gemma 4 E2B is the default. The gateway preloads the model at startup and asks Ollama to keep it warm for 30 minutes. On the dedicated preview runner, set `LUMINARY_MEALS_KEEP_WARM=1` to keep the model resident while Ollama is running. If Gemma cannot fit in memory, set `LUMINARY_MEALS_MODEL` to a locally verified smaller text model. The mobile form uses catalogue lookup if AI does not respond within about seven seconds.

Start the app from a third shell and sign in to the configured test account.

```powershell
$env:EXPO_PUBLIC_LUMINARY_MEALS_AI_URL = 'http://127.0.0.1:11438'
npm run web --workspace=mobile
```

The gateway validates the user's Supabase session and accepts the two meal operations. `LUMINARY_MEALS_TESTER_IDS` can limit an internet-accessible test endpoint to a comma-separated set of Supabase user IDs. The original catalogue search stays available if the gateway is absent. To use live catalogue-only lookup as well as the bundled records, deploy the updated `meals-api` Edge Function to the test project.

## Mobile testing from GitHub Pages

The Luminary preview uses `https://luminary-meal-ai.kulture-kawaki-orders.workers.dev`. The Worker in `tools/luminary/meal-ai-edge.mjs` accepts the two meal routes from the GitHub Pages origin and forwards them through a Cloudflare VPC Service to `127.0.0.1:11438` on the Windows host. The gateway verifies the Supabase session and the preview account allowlist. Ollama stays on its separate loopback port.

The hostname remains available across connector restarts. Live AI requires the Windows host, the Cloudflare connector, the local gateway and Ollama to be running.

1. Decide which Supabase test project and accounts the Pages build will use. Start the meal gateway against that project.
2. Make the gateway reachable through your HTTPS reverse proxy. Forward the two meal routes to `127.0.0.1:11438`. Add the site's exact origin to `LUMINARY_MEALS_ORIGINS`, for example `https://your-account.github.io`. Keep Ollama on loopback.
3. Set the Actions repository variable `EXPO_PUBLIC_LUMINARY_MEALS_AI_URL` to the HTTPS gateway base URL. The existing Pages workflow embeds the URL during export and runs meal and gateway tests before deployment.
4. Open the Pages site on the phone, sign in and try Fill from a description and optionally rank eligible recipes in Plan. The phone uses the HTTPS gateway to reach the PC. The PC and gateway need to be running when a tester uses AI.

GitHub Pages hosts the mobile web build. Expo embeds public environment variables in that build, so only the gateway URL belongs there. The gateway authenticates each request. A native Expo build can use the same HTTPS URL. A phone's loopback address points to the phone itself. [GitHub Pages hosting](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Expo environment variables](https://docs.expo.dev/guides/environment-variables/) · [Browser local network access](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Local_network_access)

The catalogue and editable meal form work with or without the gateway. Use a stable hostname for the mobile pilot. A temporary tunnel stops resolving when it expires, even though the Pages build remains online.

On a backend without the meal provenance migration, the app syncs the meal and its nutrition totals. The ingredient breakdown stays in the browser that saved it.
