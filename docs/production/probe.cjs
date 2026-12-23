/* Read-only probe of the shipped libraries. Run with Node 24 from the repository root. */
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  mod._compile(outputText, filename);
};
const { recipeCatalog } = require('../../mobile/lib/meals/catalog.ts');
const { isRecipeAllowed } = require('../../mobile/lib/meals/recommendations.ts');
const { getWorkoutCatalogSize, buildWorkoutPlan } = require('../../mobile/lib/workoutPlanning.ts');
const { CofidFoodProvider } = require('../../supabase/functions/_shared/meals/cofid.ts');
const { COFID_2021_FOODS } = require('../../supabase/functions/_shared/meals/data/cofid-2021.ts');
const { rankFoodResults } = require('../../supabase/functions/_shared/meals/ranking.ts');

const { searchOfflineFoodCatalogue } = require('../../mobile/lib/meals/offlineCatalogue.ts');
const { OpenFoodFactsProvider } = require('../../supabase/functions/_shared/meals/providers.ts');
const { normalizeGatewayResults } = require('../../mobile/lib/meals/searchNormalization.ts');

// Eight public product codes, sourced in research.md. No account data or private photos.
async function scan() {
  const results = [];
  for (const barcode of [
    '6001275000003',
    '6009522300586',
    '6001069600822',
    '60019578',
    '6001021064525',
    '6009171079987',
    '6001571015589',
    '6009518602540',
  ]) {
    let product;
    const provider = new OpenFoodFactsProvider({
      fetch: async (url, init) => {
        const endpoint = new URL(url);
        endpoint.searchParams.set(
          'fields',
          'code,product_name,brands,quantity,nutriments,serving_size',
        );
        const response = await fetch(endpoint, {
          ...init,
          headers: {
            ...init.headers,
            'User-Agent':
              'Luminary/0.1 (pilot-coverage-check; https://github.com/Maricodes21/Luminary---All-in-one-life-Dashboard)',
          },
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) product = (await response.clone().json()).product;
        return response;
      },
    });
    try {
      const rows = await provider.lookupBarcode(barcode);
      const n = product?.nutriments;
      const kcal = n?.['energy-kcal_100g'];
      const kj = n?.['energy-kj_100g'];
      const diff = kcal > 0 && kj > 0 ? Math.abs(kj / (4.184 * kcal) - 1) : null;
      results.push({
        barcode,
        returnedCodeMatches: product ? product.code === barcode : null,
        label: product
          ? [product.brands, product.product_name, product.quantity].filter(Boolean).join(' ')
          : null,
        mobileCandidate: normalizeGatewayResults(rows).length > 0,
        energyDifferencePercent: diff === null ? null : Number((100 * diff).toFixed(2)),
      });
    } catch (error) {
      results.push({ barcode, error: error.cause?.message ?? error.message });
      process.exitCode = 1;
    }
    await new Promise((resolve) => setTimeout(resolve, 750));
  }
  console.log('Open Food Facts contributors, ODbL. https://world.openfoodfacts.org/');
  console.table(results);
}

async function probe() {
  if (process.argv.includes('--live-off')) return scan();
  const provider = new CofidFoodProvider();
  const foods = {};
  for (const query of [
    'pap',
    'maize porridge',
    'boerewors',
    'biltong',
    'chakalaka',
    'amasi',
    'samp and beans',
    'bobotie',
    'vetkoek',
    'brown rice',
    'boiled egg',
    'oats',
  ]) {
    const locale = 'en-ZA';
    const results = await provider.search({ query, locale, limit: 20 });
    foods[query] = {
      gatewayCofid: rankFoodResults(results, query, new Set(), locale)
        .slice(0, 3)
        .map((r) => r.name),
      offlineCofid: searchOfflineFoodCatalogue(query, 3).map((r) => r.name),
    };
  }
  const recipes = {};
  for (const [key, dietaryPreferences, foodAllergies, maxPrepMinutes] of [
    ['any30', [], [], 30],
    ['vegetarian30', ['vegetarian'], [], 30],
    ['vegetarianNoDairy30', ['vegetarian'], ['dairy'], 30],
    ['vegan20', ['vegan'], [], 20],
  ]) {
    const allowed = recipeCatalog.filter((r) =>
      isRecipeAllowed(r, {
        dietaryPreferences,
        foodAllergies,
        dislikedIngredients: [],
        maxPrepMinutes,
      }),
    );
    recipes[key] = Object.fromEntries(
      ['breakfast', 'lunch', 'dinner', 'snack'].map((slot) => [
        slot,
        allowed.filter((r) => r.mealType === slot).length,
      ]),
    );
  }
  const workouts = {};
  for (const category of ['calisthenics', 'gym', 'cardio', 'cycling', 'yoga']) {
    const sessions = buildWorkoutPlan({
      category,
      level: 'beginner',
      daysPerWeek: 1,
      durationMinutes: 20,
      seed: '2026-12-21',
    });
    workouts[category] = {
      sessions: sessions.length,
      first: sessions[0]?.exercises.map((e) => [e.name, e.equipment]),
    };
  }
  console.log(
    JSON.stringify(
      {
        cofidRows: COFID_2021_FOODS.length,
        foods,
        catalogSize: recipeCatalog.length,
        recipes,
        movements: getWorkoutCatalogSize(),
        workouts,
      },
      null,
      2,
    ),
  );
}
probe().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
