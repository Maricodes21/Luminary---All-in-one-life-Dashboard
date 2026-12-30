// Preview and smoke test for a web export configured with a local Supabase URL.
// No production account or credentials are used.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const port = Number(process.env.LUMINARY_TEST_PORT ?? 18123);
const origin = 'http://127.0.0.1:' + port;
const root = path.resolve(process.env.LUMINARY_WEB_ROOT || path.join(__dirname, '../dist'));
const owner = '10000000-0000-0000-0000-000000000001';
const plans = new Map();
const entries = new Map();
const logs = new Map();
const confirmations = new Set();
const session = () => ({
  access_token: 'synthetic.testing.token', refresh_token: 'synthetic-testing',
  // Browser time is fixed at local lunchtime and advanced for Spotify refresh tests.
  expires_at: Math.floor(Date.now() / 1000) + 2 * 86400,
  user: { id: owner, email: 'local-test@example.invalid', app_metadata: {}, user_metadata: {} },
});
const contentTypes = {
  '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png',
  '.ttf': 'font/ttf', '.css': 'text/css', '.webmanifest': 'application/manifest+json',
};
let disconnected = false;
let onboardingComplete = true;
const trackerPrefs = new Map();
let failedRequests = 0;

function bodyAsJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())); } catch (error) { reject(error); }
    });
    request.on('error', reject);
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  const json = (data, status = 200) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
  if (url.pathname === '/demo') {
    response.writeHead(200, { 'Content-Type': 'text/html' }).end(
      '<!doctype html><title>Luminary app test</title><script>localStorage.setItem("sb-127-auth-token", '
      + JSON.stringify(JSON.stringify(session())) + ');location.replace("/plan");</script>',
    );
    return;
  }
  if (url.pathname.startsWith('/rest/v1/')) {
    const table = url.pathname.split('/').at(-1);
    if (disconnected && table !== 'profiles') {
      if (request.method !== 'GET') failedRequests++;
      return json({ message: 'Simulated loss of backend connection' }, 503);
    }
    if (table === 'confirm_planned_meal') {
      const { details } = await bodyAsJson(request);
      const active = [...logs.values()].find((meal) => meal.plan_entry_id === details.plan_entry_id);
      if (!confirmations.has(details.id)) {
        confirmations.add(details.id);
        if (!active) logs.set(details.id, details);
      }
      const saved = active ?? logs.get(details.id);
      return json(saved ? [saved] : []);
    }
    if (table === 'remove_planned_meal') {
      const { meal_id: id } = await bodyAsJson(request);
      return json(logs.delete(id));
    }
    if (table === 'meals') {
      if (request.method === 'POST') {
        for (const record of [await bodyAsJson(request)].flat()) logs.set(record.id, record);
        return json([], 201);
      }
      return json([...logs.values()]);
    }
    if ((table === 'meal_plans' || table === 'meal_plan_entries') && request.method === 'POST') {
      for (const row of [await bodyAsJson(request)].flat()) {
        (table === 'meal_plans' ? plans : entries).set(row.id, row);
      }
      return json([], 201);
    }
    if (table === 'meal_plan_entries' && request.method === 'DELETE') {
      entries.delete(url.searchParams.get('id').replace('eq.', ''));
      return json([]);
    }
    if (table === 'meal_plans') {
      return json([...plans.values()].map((plan) => ({
        ...plan, meal_plan_entries: [...entries.values()].filter((entry) => entry.plan_id === plan.id),
      })));
    }
    if (table === 'profiles') {
      if (request.method === 'POST') {
        const profile = await bodyAsJson(request);
        onboardingComplete = Boolean(profile.onboarding_complete);
        return json([], 201);
      }
      return json({ onboarding_complete: onboardingComplete, display_name: 'Mari', goals: [] });
    }
    if (table === 'tracker_preferences') return json([...trackerPrefs.values()]);
    if (table === 'save_tracker_preference') {
      const pref = await bodyAsJson(request);
      trackerPrefs.set(pref.pref_section, { section: pref.pref_section, settings: pref.pref_settings });
      return json(null);
    }
    return json([]);
  }
  // Do not serve files outside the exported app.
  let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
  if (!file.startsWith(root + path.sep)) file = path.join(root, 'index.html');
  try {
    if (!(await fs.stat(file)).isFile()) file = path.join(root, 'index.html');
  } catch {
    file = path.join(root, 'index.html');
  }
  try {
    const asset = await fs.readFile(file);
    response.writeHead(200, { 'Content-Type': contentTypes[path.extname(file)] || 'application/octet-stream' }).end(asset);
  } catch {
    response.writeHead(404).end('Export the test build first.');
  }
});

async function waitUntil(condition, label) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error(label);
}

async function checkLayouts(page) {
  const routes = [
    '/', '/plan', '/log', '/growth', '/meals', '/meals/plan-builder?profile=1', '/meals/plan-builder',
    '/health', '/habits', '/habits/new', '/money', '/grocery-budget', '/savings',
    '/tasks-notes', '/history', '/music', '/mood', '/settings', '/tracker-preferences',
    '/tracker-preferences?section=work&windows=1', '/reminders',
  ];
  const issues = [];
  for (const route of routes) {
    await page.goto(origin + route);
    await page.locator('[role=heading],button,[role=button]').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(280);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: width === 320 ? 690 : 844 });
      await page.waitForTimeout(130);
      const problems = await page.evaluate(() => {
        const problems = [];
        const viewport = document.documentElement.clientWidth;
        const selectors = '[role=button], [role=checkbox], [role=switch], [role=tab], input, [role=heading]';
        for (const element of document.querySelectorAll(selectors)) {
          const rect = element.getBoundingClientRect();
          if (!rect.height || rect.y < 0 || element.closest('[aria-hidden=true]')) continue;
          const label = (element.getAttribute('aria-label') || element.innerText || element.title || '').trim().replace(/\s+/g, ' ').slice(0, 42);
          const role = element.getAttribute('role');
          if (rect.left < -2 || rect.right > viewport + 2) problems.push('outside viewport ' + label);
          if (!label && role === 'button') problems.push('unlabelled ' + element.outerHTML.slice(0, 90));
          if ((rect.width < 24 || rect.height < 24) && role !== 'heading') problems.push('small ' + label);
        }
        return [...new Set(problems)];
      });
      for (const problem of problems) issues.push(route + ' at ' + width + 'px, ' + problem);
      if (width === 320 && process.env.LUMINARY_QA_PHOTOS) {
        const name = route.replace(/[^a-z0-9]/gi, '') || 'today';
        await page.screenshot({ path: path.join(process.env.LUMINARY_QA_PHOTOS, 'screens-' + name + '.png') });
      }
    }
  }
  assert.deepEqual(issues, []);
  console.log(routes.length * 2, 'layout checks passed');
}

async function run() {
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  if (process.argv.includes('--serve')) {
    console.log(origin + '/demo');
    return;
  }
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_EXECUTABLE || undefined,
    headless: true,
  });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Africa/Johannesburg', serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    const capturePlan = async (name) => {
      if (!process.env.LUMINARY_QA_PHOTOS) return;
      await page.evaluate(() => document.fonts.ready);
      // Wait for native-web sheet animations and cached photo transitions.
      await page.waitForTimeout(450);
      await page.waitForFunction(() => [...document.images].every((img) => img.complete));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, name + ' overflows');
      await page.screenshot({ path: path.join(process.env.LUMINARY_QA_PHOTOS, name + '.png'), animations: 'disabled' });
    };
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (dialog) => dialog.accept());

    // Fixtures use a consistent lunchtime and deterministic local dates.
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg', dateStyle: 'short' }).format(new Date());
    await page.clock.setFixedTime(new Date(today + 'T12:30:00+02:00'));
    await page.goto(origin + '/demo');
    await page.getByRole('heading', { name: 'Plan', exact: true }).waitFor();
    if (process.argv.includes('--layout')) {
      await checkLayouts(page);
      assert.deepEqual(errors, []);
      return;
    }
    await page.getByRole('button', { name: 'Add to plan' }).click();
    await page.getByRole('button', { name: /Meal plan/ }).click();
    await page.getByRole('button', { name: 'Create my week' }).click();
    await page.getByRole('checkbox', { name: 'breakfast' }).click();
    await page.getByRole('checkbox', { name: 'dinner' }).click();
    await page.getByRole('button', { name: 'Build my plan' }).click();
    await page.getByText('7 meals and snacks', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Save weekly plan' }).click();
    await waitUntil(() => entries.size === 7, 'Week did not sync');
    const planned = [...entries.values()].find((entry) => entry.local_date === today);
    assert.ok(planned);
    const lunch = planned.recipe_snapshot.name;
    if (process.env.LUMINARY_QA_PHOTOS) {
      await page.goto(origin + '/meals?mode=plan');
      await page.getByText('Planned nutrition', { exact: true }).waitFor();
      await capturePlan('nutrition');
      await page.goto(origin + '/meals/shopping-list');
      await page.getByRole('checkbox').first().waitFor();
      await capturePlan('shopping');
      await page.goto(origin + '/plan');
    }
    const unrelatedSnack = {
      id: '10000000-0000-0000-0000-000000000011', user_id: owner, name: 'Apple snack',
      meal_date: today, consumed_at: today + 'T07:00:00Z', meal_type: 'snack', calories: 100,
    };
    // Backfill a snack from another device, then read it through the normal app bootstrap.
    logs.set(unrelatedSnack.id, unrelatedSnack);
    await page.goto(origin + '/meals');
    await page.getByRole('button', { name: 'Review portion for ' + lunch, exact: true }).waitFor();
    assert.equal(await page.getByText(lunch, { exact: true }).filter({ visible: true }).count(), 1);
    await page.goto(origin + '/');
    assert.equal(await page.getByRole('button', { name: 'Log planned meal' }).count(), 0);
    await page.getByRole('button', { name: /^Meals.*Next planned/ }).click();
    await page.getByRole('button', { name: 'Review portion for ' + lunch, exact: true }).click();
    await page.getByRole('heading', { name: lunch, exact: true }).waitFor();
    const confirm = page.getByRole('button', { name: 'Log this portion' });
    disconnected = true;
    // Dispatching a second click immediately exercises the local idempotency guard.
    await confirm.evaluate((button) => { button.click(); button.click(); });
    await page.getByText(lunch, { exact: true }).filter({ visible: true }).first().waitFor();
    await waitUntil(() => failedRequests > 0, 'Offline log did not attempt to sync');
    await page.reload();
    await page.getByText(lunch, { exact: true }).filter({ visible: true }).first().waitFor();
    await page.locator('a[role=tab][href="/plan"]').click();
    await page.getByRole('button', { name: /Afternoon.*done/ }).click();
    await page.getByText(lunch, { exact: true }).filter({ visible: true }).first().waitFor();
    await page.locator('a[role=tab][href="/"]').click();
    await page.getByRole('button', { name: /^Meals.*kcal/ }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Log planned meal' }).count(), 0);
    await page.getByRole('tab', { name: 'Growth', exact: true }).click();
    await page.getByRole('button', { name: /Meal logging.*1 day/ }).waitFor();
    await page.getByRole('button', { name: 'Compare periods' }).click();
    await page.getByRole('heading', { name: 'Compare periods' }).waitFor();
    await page.getByRole('button', { name: 'Back to Growth' }).click();
    await page.getByRole('button', { name: /Meal logging.*1 day/ }).click();
    try {
      await page.getByRole('heading', { name: 'History', exact: true }).waitFor({ timeout: 5000 });
    } catch (error) {
      console.error(page.url(), (await page.locator('body').innerText()).slice(-1500), errors);
      throw error;
    }
    await page.getByRole('button', { name: 'Show selected day' }).click();
    await page.getByText(lunch, { exact: true }).filter({ visible: true }).waitFor();
    await page.getByRole('button', { name: 'Apple snack snack · 100 kcal' }).waitFor();

    disconnected = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await waitUntil(() => logs.size === 2, 'Offline lunch did not sync');
    const saved = [...logs.values()].find((meal) => meal.plan_entry_id === planned.id);
    assert.equal(saved.meal_date, today);
    assert.equal(confirmations.size, 1);

    const second = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Africa/Johannesburg', serviceWorkers: 'block' });
    const secondPage = await second.newPage();
    await secondPage.clock.setFixedTime(new Date(today + 'T12:30:00+02:00'));
    await secondPage.goto(origin + '/demo');
    await secondPage.getByRole('button', { name: /Afternoon.*done/ }).click();
    await secondPage.getByText(lunch, { exact: true }).first().waitFor();
    await second.close();

    disconnected = true;
    await page.getByRole('button', { name: 'Undo planned log' }).click();
    await page.getByText(lunch, { exact: true }).filter({ visible: true }).waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Apple snack snack · 100 kcal' }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: /^Apple snack .*snack .*100 kcal/ }).waitFor();
    assert.equal(await page.getByText(lunch, { exact: true }).filter({ visible: true }).count(), 0);
    disconnected = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await waitUntil(() => logs.size === 1, 'Offline undo did not reach the server');
    assert.ok(logs.has(unrelatedSnack.id));
    await page.goto(origin + '/plan');
    await page.getByText(lunch, { exact: true }).filter({ visible: true }).waitFor();
    await page.getByText('12:30 · Lunch', { exact: true }).waitFor();
    if (process.argv.includes('--pilot')) {
      await page.goto(origin + '/meals/plan-builder');
      await page.getByRole('radio', { name: 'Month', exact: true }).click();
      await page.getByRole('checkbox', { name: 'breakfast', exact: true }).click();
      await page.getByRole('checkbox', { name: 'lunch', exact: true }).click();
      await page.getByRole('button', { name: 'Build my plan' }).click();
      const days = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();
      await page.getByText(days + ' meals and snacks', { exact: true }).waitFor();

      const swapMeal = page.getByRole('button', { name: /^Swap / }).first();
      const originalMeal = await swapMeal.getAttribute('aria-label');
      await swapMeal.click();
      const alternative = page.getByRole('radio', { name: /kcal$/ }).first();
      await alternative.waitFor();
      await page.getByText('Back to review', { exact: true }).click();
      assert.equal(await swapMeal.getAttribute('aria-label'), originalMeal);
      await swapMeal.click();
      await alternative.click();
      await capturePlan('swap-meal');
      assert.equal(await alternative.getAttribute('aria-checked'), 'true');
      await page.getByText('Swap meal', { exact: true }).click();
      await page.getByText(days + ' meals and snacks', { exact: true }).waitFor();
      assert.notEqual(await swapMeal.getAttribute('aria-label'), originalMeal);
      const remove = page.getByRole('button', { name: /^Remove dinner / }).first();
      await remove.click();
      await page.getByText((days - 1) + ' meals and snacks', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Next plan day' }).click();
      await remove.waitFor();
      // Start on Monday, a scheduled day, so the same flow runs on weekends.
      await page.clock.setFixedTime(new Date('2026-12-14T12:30:00+02:00'));
      await page.goto(origin + '/health');
      await page.getByRole('button', { name: /Plan your first week/ }).click();
      await page.getByRole('button', { name: /Gym Machines and weights/ }).click();
      await page.getByRole('button', { name: /Cycling Indoor or outdoor/ }).click();
      await page.getByText('Preview workout plan', { exact: true }).click();
      await page.getByText('Save workout plan', { exact: true }).waitFor();
      assert.equal(await page.getByText(/minutes this week|min \/ week|Workout history/).count(), 0);
      await page.getByText('Save workout plan', { exact: true }).click();
      await page.getByText('Rebuild week', { exact: true }).waitFor();
      await page.getByText('Week overview', { exact: true }).click();
      await page.getByRole('button', { name: 'Edit plan', exact: true }).click();
      await page.getByText('Rebuild week', { exact: true }).click();
      await page.getByText('How do you like to train?', { exact: true }).waitFor();
      await page.goto(origin + '/health');
      await page.getByRole('button', { name: 'Edit plan', exact: true }).click();
      const monday = page.getByRole('button', { name: /Options for Mon/ });
      await monday.waitFor();
      await capturePlan('edit-week');
      await monday.click();
      await page.getByText('Edit day', { exact: true }).filter({ visible: true }).last().click();
      const removeMove = page.getByRole('button', { name: /^Remove / }).filter({ visible: true }).first();
      await removeMove.waitFor();
      await capturePlan('edit-day');
      const swapMove = page.getByRole('button', { name: /^Swap / }).first();
      await swapMove.click();
      await page.getByText('Swap exercise', { exact: true }).waitFor();
      const alternativeMove = page.getByRole('button', { name: /^Choose /, disabled: false }).last();
      const replacementName = (await alternativeMove.getAttribute('aria-label')).slice('Choose '.length);
      await alternativeMove.click();
      await page.getByRole('button', { name: 'Remove ' + replacementName, exact: true }).waitFor();
      const removedMove = await removeMove.getAttribute('aria-label');
      await removeMove.click();
      await page.getByText('Undo removal of ' + removedMove.slice(7), { exact: true }).click();
      await removeMove.click();
      await page.getByText('Save changes', { exact: true }).click();
      await monday.click();
      await page.getByText('Edit day', { exact: true }).filter({ visible: true }).last().click();
      assert.equal(await page.getByRole('button', { name: removedMove, exact: true }).count(), 0);
      await page.getByText('Skip day', { exact: true }).click();
      await page.getByText('Skip this day', { exact: true }).click();
      await page.getByText('Skipped', { exact: true }).waitFor();
      await monday.click();
      await page.getByText('Restore workout', { exact: true }).click();
      await monday.click();
      await page.getByText('Edit day', { exact: true }).filter({ visible: true }).last().click();
      await page.getByText('Delete day', { exact: true }).click();
      await page.getByText('Keep editing', { exact: true }).click();
      await page.getByRole('button', { name: 'Close', exact: true }).last().click();
      await page.getByText('Week overview', { exact: true }).click();
      await page.getByRole('button', { name: /View session/ }).click();
      await page.getByText('Warm-up and cooldown', { exact: true }).waitFor();
      await capturePlan('session');
      await page.getByRole('button', { name: 'Close', exact: true }).last().click();
      await page.getByRole('button', { name: 'Next workout week', exact: true }).click();
      assert.equal(await page.getByRole('button', { name: 'Mark workout done' }).count(), 0);
      await page.getByRole('button', { name: 'Previous workout week' }).click();
      await page.getByRole('button', { name: 'Mark workout done' }).click();
      await page.getByText(/Workout completed/).first().waitFor();
      // Deleting one Tuesday must not erase the next week's session or Monday's log.
      await page.getByRole('button', { name: 'Edit plan', exact: true }).click();
      const tuesday = page.getByRole('button', { name: /Options for Tue/ });
      await tuesday.click();
      await page.getByText('Edit day', { exact: true }).filter({ visible: true }).last().click();
      await page.getByText('Delete day', { exact: true }).click();
      await page.getByText('Delete this day', { exact: true }).click();
      await page.getByRole('button', { name: /View Tue.*session/ }).waitFor({ state: 'hidden' });
      await page.reload();
      await page.getByRole('button', { name: 'Edit plan', exact: true }).click();
      await page.getByText('Rebuild week', { exact: true }).waitFor();
      assert.equal(await tuesday.count(), 0);
      await page.getByText('Week overview', { exact: true }).click();
      await page.getByRole('button', { name: 'Next workout week', exact: true }).click();
      await page.getByRole('button', { name: 'Edit plan', exact: true }).click();
      await tuesday.waitFor();
      await page.clock.setFixedTime(new Date(today + 'T12:30:00+02:00'));

      await page.goto(origin + '/grocery-budget');
      await page.getByRole('textbox', { name: 'Amount' }).fill('500');
      await page.getByText('Weekly', { exact: true }).click();
      await page.getByRole('button', { name: 'Save grocery allowance' }).click();
      await page.goto(origin + '/money?capture=1');
      await page.getByRole('textbox', { name: 'Amount' }).fill('100');
      await page.getByRole('textbox', { name: 'Merchant' }).fill('Test Grocer');
      await page.getByRole('checkbox', { name: 'Mark as grocery purchase' }).click();
      await page.getByText('Log purchase', { exact: true }).click();
      await page.goto(origin + '/grocery-budget');
      await page.getByText(/400.*left this week/).waitFor();

      await page.goto(origin + '/tasks-notes?capture=task');
      await page.getByRole('textbox', { name: 'Title' }).fill('Collect parcel');
      await page.locator('input[type=date]').fill(today);
      await page.getByRole('button', { name: 'Save task' }).click();
      await page.getByText('Due today', { exact: true }).waitFor();
      await page.goto(origin + '/');
      await page.getByRole('button', { name: /Tasks and Notes.*Collect parcel.*Due today/ }).waitFor();
      await page.goto(origin + '/plan');
      await page.getByRole('checkbox', { name: 'Mark Collect parcel done' }).click();
      await page.goto(origin + '/history');
      await page.getByRole('button', { name: 'Collect parcel Task completed' }).waitFor();

      await page.goto(origin + '/tasks-notes?capture=note');
      await page.getByRole('textbox', { name: 'Title' }).fill('Book idea');
      await page.getByRole('textbox', { name: 'Note body' }).fill('Private test note content');
      await page.getByRole('button', { name: 'Save note' }).click();
      await page.goto(origin + '/');
      await page.getByRole('button', { name: /Tasks and Notes.*Book idea/ }).waitFor();
      await page.goto(origin + '/history');
      await page.getByRole('button', { name: 'Book idea Note' }).waitFor();
      assert.equal(await page.getByText('Private test note content', { exact: true }).count(), 0);
      console.log('Passed pilot UI: monthly meal preview, mixed workout save, shared grocery spending, dated task and private note.');
    }
    if (process.argv.includes('--schedule')) {
      await page.goto(origin + '/');
      await page.getByRole('heading', { name: 'Good afternoon, Mari', exact: true }).waitFor();
      await page.goto(origin + '/habits');
      await page.getByRole('button', { name: 'Edit windows' }).click();
      await page.getByRole('button', { name: 'Edit Afternoon' }).click();
      await page.getByLabel('Window name', { exact: true }).fill('After lunch');
      await page.getByRole('button', { name: 'Apply window' }).click();
      await page.getByRole('button', { name: 'Add window', exact: true }).click();
      await page.getByLabel('Window name', { exact: true }).fill('Wind down');
      for (const [field, value] of [['Start time', '21:00'], ['End time', '21:30']]) {
        await page.getByRole('button', { name: new RegExp('^' + field + ',') }).click();
        await page.getByLabel('Find ' + field, { exact: true }).fill(value);
        await page.getByRole('radio', { name: value, exact: true }).click();
      }
      await page.getByRole('button', { name: 'Apply window' }).click();
      await page.getByRole('button', { name: 'Save preferences' }).click();
      await waitUntil(() => trackerPrefs.get('work')?.settings.windows.some((w) => w.name === 'After lunch'), 'Habit window missing');
      await page.goto(origin + '/plan');
      await page.getByText('After lunch', {exact:true}).first().waitFor();
      if (process.env.LUMINARY_QA_PHOTOS) await page.screenshot({ path:path.join(process.env.LUMINARY_QA_PHOTOS, 'windowchange.png') });
      await page.getByRole('button', {name:'Add habit to Wind down'}).click();
      await page.getByRole('button', {name:/Time window, Wind down/}).waitFor();
      await page.goto(origin + '/plan');
      await page.getByRole('button', { name: 'Add to plan' }).click();
      await page.getByRole('button', { name: 'Meal times', exact:true }).click();
      if (process.env.LUMINARY_QA_PHOTOS) await page.screenshot({ path:path.join(process.env.LUMINARY_QA_PHOTOS, 'mealtimes.png') });
      await page.getByRole('button', {name:/Lunch, 12:30/}).click();
      await page.getByLabel('Find Lunch').fill('11:06');
      await page.getByRole('radio', {name:'11:06'}).click();
      await page.getByRole('button', { name: 'Save preferences', exact:true }).click();
      await page.getByText('11:06 · Lunch', {exact:true}).waitFor();
      await page.reload();
      await page.getByText('11:06 · Lunch', {exact:true}).waitFor();
      await page.getByRole('button', { name: 'Add habit to After lunch' }).waitFor();
      assert.equal(trackerPrefs.get('meals').settings.mealTimes.lunch, '11:06');
      if (process.env.LUMINARY_QA_PHOTOS) await page.screenshot({ path: path.join(process.env.LUMINARY_QA_PHOTOS, 'newplan.png') });
      await page.getByRole('button', { name: 'Log ' + lunch, exact: true }).click();
      await page.getByRole('button', { name: 'Remove from plan', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Go back', exact: true }).first().click();
      await page.getByText('11:06 · Lunch', { exact: true }).waitFor();
      await page.goto(origin + '/habits/library');
      await page.getByRole('button', { name: 'Evening', exact: true }).click();
      await page.getByRole('button', { name: /Add Prepare breakfast/ }).click();
      await page.getByRole('button', { name: 'Afternoon', exact: true }).click();
      await page.getByRole('button', { name: /Add Take a short walk after lunch/ }).click();
      await page.goto(origin + '/plan');
      await page.getByText('Prepare breakfast the night before', { exact: true }).first().waitFor();
      await page.getByText('Take a short walk after lunch', { exact: true }).first().waitFor();

      // Two entries can share a meal type and a date. Delete just one and
      // verify the surviving entry, its diary neighbours and the other dates.
      for (const key of ['one', 'two']) {
        const id = 'snack-' + key;
        const ingredients = [
          { id: 'beans', name: key === 'one' ? 'canned black beans' : 'Black beans', quantity: 100, unit: 'g' },
          { id: 'beans-volume', name: 'black beans', quantity: 1, unit: key === 'one' ? 'cup' : 'cups' },
          { id: 'peas', name: key === 'one' ? 'Canned chickpeas' : 'chickpeas', quantity: 40, unit: 'g' },
        ];
        const recipeSnapshot = { ...planned.recipe_snapshot.recipeSnapshot, ingredients, servings: 1 };
        const recipe = { ...planned.recipe_snapshot, id, name: 'Fruit snack ' + key, mealType: 'snack', recipeSnapshot };
        entries.set(id, { ...planned, id, meal_type: 'snack', recipe_snapshot: recipe });
      }
      await page.goto(origin + '/meals/shopping-list');
      await page.getByRole('button', { name: /^Protein.*collected/ }).first().click();
      const beans = page.getByRole('checkbox', { name: /^Black beans / });
      await beans.waitFor();
      assert.equal(await beans.count(), 1);
      assert.equal(await page.getByRole('checkbox', { name: /^Chickpeas / }).count(), 1);
      await page.setViewportSize({ width: 320, height: 690 });
      await beans.click();
      await page.getByRole('checkbox', { name: /^Black beans /, checked: true }).waitFor();
      if (process.env.LUMINARY_QA_PHOTOS) await page.screenshot({ path: path.join(process.env.LUMINARY_QA_PHOTOS, 'groceries.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + '/meals?mode=plan');
      await page.getByRole('button', { name: 'Edit day', exact: true }).click();
      await page.getByText('Add a meal', { exact: true }).waitFor();
      await page.goto(origin + '/meals?mode=plan');
      await page.getByRole('button', { name: 'Plan options', exact: true }).click();
      await page.getByRole('button', { name: 'Edit plan', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Close' }).last().click();
      await page.getByText(/Lunch · 11:06/).waitFor();
      if (process.env.LUMINARY_QA_PHOTOS) await page.screenshot({ path:path.join(process.env.LUMINARY_QA_PHOTOS,'twosnacks.png'), fullPage:true });
      await page.getByRole('button', { name: 'Delete Fruit snack one', exact: true }).click();
      await waitUntil(() => !entries.has('snack-one'), 'First snack did not sync');
      await page.reload();
      await page.getByRole('button', { name: 'Delete Fruit snack two', exact: true }).waitFor();
      assert.equal(await page.getByText('Fruit snack one', { exact: true }).count(), 0);
      await page.goto(origin + '/plan');
      await page.getByRole('button', { name: 'Log ' + lunch, exact: true }).click();
      await page.getByRole('button', { name: 'Remove from plan', exact: true }).click();
      await waitUntil(() => !entries.has(planned.id), 'Single-entry deletion did not sync');
      assert.ok(entries.has('snack-two'));
      assert.equal(entries.size, 7);
      assert.ok(logs.has(unrelatedSnack.id));
      console.log('Passed preferred greeting, empty renamed window, preselected habit, custom lunch time, reload, grouped groceries and removal of one of two snacks.');
      trackerPrefs.clear();
    }
    if (process.argv.includes('--setup')) {
      onboardingComplete = false;
      const setup = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Africa/Johannesburg', serviceWorkers: 'block' });
      const setupPage = await setup.newPage();
      setupPage.setDefaultTimeout(14000);
      await setupPage.clock.setFixedTime(new Date(today + 'T12:30:00+02:00'));
      await setupPage.goto(origin + '/demo');
      const photo = async (name) => {
        if (!process.env.LUMINARY_QA_PHOTOS) return;
        await setupPage.waitForTimeout(350);
        await setupPage.screenshot({path: path.join(process.env.LUMINARY_QA_PHOTOS, name + '.png')});
      };
      setupPage.on('pageerror', (error) => errors.push(error.message));
      await setupPage.getByRole('heading', { name: 'Your usual week', exact: true }).waitFor();
      await photo('setupwork');
      await setupPage.getByRole('button', { name: /End time,/ }).click();
      await setupPage.getByLabel('Find End time').fill('16:45');
      await setupPage.getByRole('radio', { name: '16:45' }).click();
      await setupPage.getByRole('checkbox', { name: new Date(today + 'T12:30:00+02:00').toLocaleDateString('en-ZA', { weekday: 'short', timeZone: 'Africa/Johannesburg' }), exact: true }).click();
      await setupPage.getByRole('button', { name: /^Next:/ }).click();
      await setupPage.getByRole('button', { name: 'Increase servings' }).click();
      await setupPage.getByText(/Each recipe makes 2 portions/).waitFor();
      await setupPage.getByRole('button', { name: /Cooking time/ }).click();
      await setupPage.getByText('Up to 20 min', { exact: true }).click();
      await setupPage.getByRole('button', { name: 'Meal times', exact: true }).click();
      await setupPage.getByRole('button', { name: /Breakfast, 07:30/ }).click();
      await setupPage.getByLabel('Find Breakfast', { exact: true }).fill('08:15');
      await setupPage.getByRole('radio', { name: '08:15', exact: true }).click();
      await setupPage.getByRole('button', { name: /Calorie & macro targets/ }).click();
      for (const [label, value] of [['Height (cm)', '170'], ['Weight (kg)', '70'], ['Age in years', '30']]) {
        await setupPage.getByRole('button', { name: label + ', Choose' }).click();
        await setupPage.getByLabel('Find ' + label, { exact: true }).fill(value);
        await setupPage.getByRole('radio', { name: new RegExp('^' + value + ' ') }).click();
      }
      for (const [label, option] of [['Sex for calculation', 'Female'], ['Activity', 'Moderately active'], ['Weight goal', 'Lose weight']]) {
        await setupPage.getByRole('button', { name: new RegExp(label) }).click();
        await setupPage.getByRole('radio', { name: option }).click();
      }
      await setupPage.getByText('Maintenance · 2476 kcal/day', { exact: true }).waitFor();
      assert.equal(await setupPage.getByText(/BMI/).count(), 0);
      await setupPage.getByText('350 kcal daily deficit', { exact: true }).waitFor();
      for (const [goal, outcome] of [['Maintain weight', '2476 kcal/day'], ['Gain muscle · lean bulk', '124 kcal daily surplus'], ['Gain weight · bulk', '300 kcal daily surplus'], ['Lose weight', '350 kcal daily deficit']]) {
        await setupPage.getByRole('button', { name: /Weight goal,/ }).click();
        await setupPage.getByRole('radio', { name: goal, exact: true }).click();
        await setupPage.getByText(outcome, { exact: true }).waitFor();
        if (goal.startsWith('Gain muscle')) {
          await setupPage.getByRole('button', { name: 'Use these targets' }).scrollIntoViewIfNeeded();
          await photo('goals');
        }
      }
      await setupPage.getByRole('button', { name: 'Use these targets' }).click();
      await setupPage.getByRole('checkbox', { name: /vegetarian/i }).click();
      await setupPage.getByRole('checkbox', { name: 'None', exact: true }).click();
      await setupPage.getByRole('button', { name: /^Next:/ }).click();
      await setupPage.getByRole('checkbox', { name: 'Gym' }).click();
      await setupPage.getByRole('checkbox', { name: 'Tue' }).click();
      await setupPage.getByRole('button', { name: /Time per session/ }).click();
      await setupPage.getByRole('radio', { name: '30 min', exact: true }).click();
      await setupPage.getByRole('button', { name: /Main goal/ }).click();
      await setupPage.getByText('Improve endurance', { exact: true }).click();
      await setupPage.getByRole('button', { name: /^Next:/ }).click();
      await photo('setuphabits');
      await setupPage.getByRole('button', { name: 'Edit windows' }).click();
      await setupPage.getByRole('button', { name: 'Add window', exact: true }).click();
      await setupPage.getByLabel('Window name', { exact: true }).fill('Commute');
      await setupPage.getByRole('button', { name: 'Apply window' }).click();
      await setupPage.getByRole('button', { name: 'Done editing windows' }).click();
      await setupPage.getByRole('button', { name: 'Pick habits' }).click();
      await setupPage.getByRole('button', { name: /Time window,/ }).click();
      await setupPage.getByRole('radio', { name: 'Commute' }).click();
      await setupPage.getByRole('button', { name: 'Read', exact: true }).click();
      await setupPage.getByRole('button', { name: /^Next:/ }).click();
      await setupPage.getByRole('textbox', { name: 'Monthly income' }).fill('6000');
      await setupPage.getByRole('button', { name: 'Add bill', exact: true }).click();
      await setupPage.getByRole('button', { name: /Bill type,/ }).click();
      await setupPage.getByRole('radio', { name: 'Phone & internet' }).click();
      await setupPage.getByRole('textbox', { name: 'Bill name' }).fill('Internet');
      await setupPage.getByRole('textbox', { name: 'Bill amount' }).fill('650');
      await setupPage.getByRole('button', { name: 'Add another bill' }).click();
      await setupPage.getByRole('textbox', { name: 'Bill name' }).last().fill('Bus pass');
      await setupPage.getByRole('textbox', { name: 'Bill amount' }).last().fill('250');
      await setupPage.getByRole('button', { name: /Bill type,/ }).last().click();
      await setupPage.getByRole('radio', { name: 'Transport' }).click();
      await setupPage.getByRole('textbox', { name: 'Goal name' }).fill('Emergency fund');
      await setupPage.getByRole('textbox', { name: 'Target amount' }).fill('3000');
      await setupPage.getByRole('button', { name: 'Review setup', exact: true }).click();
      await setupPage.getByRole('heading', { name: 'Review your setup' }).waitFor();
      await photo('reviewfinal');
      await setupPage.getByRole('button', { name: 'Open Today', exact: true }).click();
      await setupPage.getByRole('heading', { name: /Good afternoon/ }).waitFor();
      await setupPage.getByRole('button', { name: /^Habits/ }).first().click();
      await setupPage.getByRole('heading', { name: 'Habits', exact: true }).waitFor();
      await setupPage.getByRole('checkbox', { name: /Mark Read done/ }).click();
      await setupPage.getByRole('checkbox', { name: /Mark Read incomplete/ }).waitFor();
      assert.ok(onboardingComplete);
      await waitUntil(() => trackerPrefs.size === 3, 'Confirmed setup preferences did not sync');
      assert.equal(trackerPrefs.get('meals').settings.servings, 2);
      assert.equal(trackerPrefs.get('meals').settings.targets.calories, 2126);
      assert.equal(trackerPrefs.get('workouts').settings.minutes, 30);
      await setupPage.goto(origin + '/log');
      await setupPage.getByRole('button', { name: /^Meals/ }).first().click();
      await setupPage.getByRole('button', { name: /Daily targets/ }).first().click();
      await setupPage.getByText(/Each recipe makes 2 portions/).first().waitFor();
      await setupPage.getByText(/2126 kcal.*126 g protein/).first().waitFor();
      assert.ok(setupPage.url().includes('/meals/plan-builder'));
      await setupPage.getByRole('button', { name: 'Increase servings' }).click();
      assert.equal(await setupPage.getByText('Food region', { exact: true }).count(), 0);
      await setupPage.getByLabel('Date of birth').fill((Number(today.slice(0,4)) - 30) + '-01-01');
      for (const [label, value] of [['Height (cm)', '170'], ['Weight (kg)', '70']]) {
        await setupPage.getByRole('button', { name: new RegExp('^' + label.split(' ')[0] + ' ') }).first().click();
        await setupPage.getByLabel('Find ' + label, { exact: true }).fill(value);
        await setupPage.getByRole('radio', { name: new RegExp('^' + value + ' ') }).click();
      }
      await setupPage.getByRole('button', { name: /Weight goal,/ }).click();
      await setupPage.getByRole('radio', { name: /Gain muscle/ }).click();
      for (const [label, option] of [['Sex for calculation', 'Female'], ['Activity', 'Moderately active']]) {
        await setupPage.getByRole('button', { name: new RegExp(label) }).click();
        await setupPage.getByRole('radio', { name: option, exact: true }).click();
      }
      await setupPage.getByText('2600 kcal/day', { exact: true }).waitFor();
      await setupPage.getByRole('button', { name: 'Use these targets' }).click();
      await setupPage.getByRole('button', { name: /Cooking time/ }).click();
      await setupPage.getByText('Up to 45 min', { exact: true }).click();
      await setupPage.getByRole('textbox', { name: 'Amount' }).fill('950');
      await setupPage.getByText(/Each recipe makes 3 portions/).first().waitFor();
      await setupPage.getByRole('button', { name: 'Save preferences', exact: true }).click();
      await waitUntil(() => trackerPrefs.get('meals').settings.servings === 3, 'Servings did not persist');
      assert.equal(trackerPrefs.get('meals').settings.targetGoal, 'lean');
      assert.equal(trackerPrefs.get('meals').settings.targets.calories, 2600);
      assert.equal(trackerPrefs.get('meals').settings.minutes, 45);
      assert.equal(trackerPrefs.get('meals').settings.mealTimes.breakfast, '08:15');
      await setupPage.goto(origin + '/meals/plan-builder');
      await setupPage.getByText(/Each recipe makes 3 portions/).first().waitFor();
      assert.equal(await setupPage.getByRole('textbox', { name: 'Amount' }).inputValue(), '950');
      await setupPage.getByRole('button', { name: /Add preference/ }).click();
      await setupPage.getByRole('textbox', { name: 'Other dietary preference' }).waitFor();
      await setupPage.getByRole('textbox', { name: 'Other dietary preference' }).fill('kosher');
      await setupPage.getByRole('button', { name: 'Add to preferences' }).click();
      await setupPage.getByText('Kosher', { exact: true }).waitFor();
      assert.ok(setupPage.url().includes('/meals/plan-builder'));
      await setupPage.getByRole('button', { name: /Add allergies/ }).click();
      await setupPage.getByRole('button', { name: 'peanut', exact: true }).click();
      await setupPage.getByRole('button', { name: 'Save preferences' }).click();
      await waitUntil(() => trackerPrefs.get('meals').settings.allergies?.includes('peanut'), 'Allergy did not persist');
      assert.ok(trackerPrefs.get('meals').settings.diet.includes('kosher'));
      console.log('Passed inline profile, meal preferences and grocery budget persistence.');
      await setupPage.goto(origin + '/plan');
      await setupPage.getByRole('button', { name: /Work hours.*09:00/ }).waitFor();
      await setupPage.getByRole('button', { name: 'Add habit to Afternoon' }).waitFor();
      await setupPage.getByRole('button', { name: 'Add habit to Evening' }).waitFor();
      await photo('planfirst');
      await setupPage.getByRole('button', { name: 'Week view' }).click();
      await setupPage.getByRole('button', { name: 'Day view' }).waitFor();
      await photo('planweek');
      await setupPage.getByRole('button', { name: 'Day view' }).click();
      await setupPage.getByRole('button', { name: /Commute.*done/ }).click();
      await setupPage.getByRole('checkbox', { name: 'Mark Read incomplete' }).click();
      await setupPage.getByRole('checkbox', { name: 'Mark Read done' }).waitFor();
      await setupPage.getByRole('button', { name: 'Add to plan' }).click();
      await setupPage.getByRole('button', { name: /^Add task/ }).click();
      assert.equal(await setupPage.locator('input[type=date]').inputValue(), today);
      await setupPage.getByRole('textbox', { name: 'Title' }).fill('Collect parcel');
      await setupPage.getByRole('button', { name: /Reminder time/ }).click();
      await setupPage.getByLabel('Find Reminder time (optional)').fill('15:00');
      await setupPage.getByRole('radio', { name: '15:00' }).click();
      await setupPage.getByRole('button', { name: 'Save task' }).click();
      await setupPage.getByRole('button', { name: 'Tasks and Notes', exact: true }).click();
      await setupPage.getByRole('button', { name: 'New note' }).click();
      await setupPage.getByRole('textbox', { name: 'Title' }).fill('Garden ideas');
      await setupPage.getByRole('textbox', { name: 'Note body' }).fill('Plant jasmine');
      await setupPage.getByRole('button', { name: 'Save note' }).click();
      await setupPage.getByRole('button', { name: 'Tasks and Notes', exact: true }).click();
      await setupPage.getByText('Garden ideas', { exact: true }).first().waitFor();
      await setupPage.getByText('Collect parcel', { exact: true }).filter({ visible: true }).first().waitFor();
      await setupPage.setViewportSize({ width: 320, height: 680 });
      await photo('taskmini');
      await setupPage.setViewportSize({ width: 390, height: 844 });
      await setupPage.goto(origin + '/plan');
      await setupPage.getByRole('checkbox', { name: 'Mark Collect parcel done' }).waitFor();
      await photo('planmixed');
      await setupPage.goto(origin + '/');
      await setupPage.getByRole('button', { name: 'Check in with your mood' }).click();
      await setupPage.getByRole('checkbox', { name: 'Joyful' }).click();
      await setupPage.getByRole('button', { name: 'Save mood' }).click();
      await setupPage.getByRole('button', { name: 'Edit mood · Joyful' }).click();
      await setupPage.getByRole('checkbox', { name: 'Focused' }).click();
      await setupPage.getByRole('button', { name: 'Save mood' }).click();
      await setupPage.getByRole('button', { name: 'Edit mood · Focused' }).scrollIntoViewIfNeeded();
      await photo('listening');
      await setupPage.goto(origin + '/money');
      await setupPage.getByRole('button', { name: /Bus pass.*Transport.*Unpaid/ }).waitFor();
      await setupPage.getByRole('button', { name: /Internet.*Unpaid/ }).waitFor();
      const sections = await setupPage.locator('body').innerText();
      assert.ok(sections.includes('Recent transactions') && sections.includes('Upcoming bills'));
      assert.ok(sections.indexOf('Recent transactions') < sections.indexOf('Upcoming bills'));
      assert.ok(sections.indexOf('Upcoming bills') < sections.indexOf('Grocery allowance'));
      await setupPage.getByRole('button', { name: 'Income & budget' }).click();
      await setupPage.getByText('Record income', { exact: true }).click();
      await setupPage.getByRole('textbox', { name: 'Name' }).fill('Salary');
      await setupPage.getByRole('textbox', { name: 'Amount' }).fill('6000');
      await setupPage.getByRole('button', { name: 'Save income' }).click();
      await setupPage.getByText(/5.?100.00 after upcoming bills/).waitFor();
      await setupPage.getByRole('button', { name: /Internet.*Unpaid/ }).click();
      await setupPage.getByRole('button', { name: 'Record payment' }).click();
      await setupPage.getByRole('button', { name: /Internet.*Paid/ }).waitFor();
      await setupPage.getByText(/5.?100.00 after upcoming bills/).waitFor();
      await setupPage.goto(origin + '/savings');
      await setupPage.getByRole('button', { name: /Emergency fund/ }).click();
      await setupPage.getByRole('button', { name: 'Log savings' }).click();
      await setupPage.getByRole('textbox', { name: 'Contribution', exact: true }).fill('200');
      await setupPage.getByRole('button', { name: 'Save contribution' }).click();
      await setupPage.getByText(/R.?200.00/, { exact: false }).filter({ visible: true }).first().waitFor();
      if (process.argv.includes('--spotify')) {
        let exchanges = 0, refreshes = 0, recaps = 0;
        await setup.route('https://accounts.spotify.com/authorize**', async (route) => {
          const query = new URL(route.request().url()).searchParams;
          const callback = new URL(query.get('redirect_uri'));
          assert.equal(callback.origin, origin);
          callback.searchParams.set('state', query.get('state'));
          callback.searchParams.set('code', 'fixture-code');
          await route.fulfill({status: 302, headers:{ location: callback.href }});
        });
        await setup.route('https://accounts.spotify.com/api/token', async (route) => {
          const form = new URLSearchParams(route.request().postData());
          const response = (json, status = 200) => route.fulfill({status, json, headers:{ 'access-control-allow-origin': '*' }});
          if (form.get('grant_type') === 'authorization_code') {
            exchanges++;
            return response({ access_token: 'initial', refresh_token: 'refresh-only-for-fixture', expires_in: 3600 });
          }
          refreshes++;
          assert.equal(form.get('refresh_token'), 'refresh-only-for-fixture');
          if (refreshes === 2) return response({ error: 'invalid_grant' }, 400);
          return response({ access_token: 'renewed', expires_in: 3600 });
        });
        await setup.route('https://api.spotify.com/v1/**', async (route) => {
          recaps++;
          return route.fulfill({json:{ items:[], cursors:{} }, headers:{ 'access-control-allow-origin': '*' }});
        });
        await setupPage.goto(origin + '/music');
        await setupPage.getByRole('button', { name: 'Connect Spotify', exact: true }).click();
        await setupPage.getByText('No plays recorded today', { exact: true }).waitFor();
        await waitUntil(() => recaps === 1, 'Missing initial Spotify recap');
        await setupPage.close();
        for (const n of [1,2]) {
          const reopened = await setup.newPage();
          reopened.setDefaultTimeout(12000);
          await reopened.clock.setFixedTime(new Date(today + 'T' + (12 + n) + ':45:00+02:00'));
          await reopened.goto(origin + '/music');
          if (n === 1) await reopened.getByText('No plays recorded today', { exact: true }).waitFor();
          else {
            await waitUntil(() => refreshes === 2, 'Expired refresh token not checked on reopen');
            await reopened.getByRole('button', { name: 'Connect Spotify', exact: true }).waitFor();
          }
          await reopened.close();
        }
        assert.equal(exchanges, 1);
        assert.equal(refreshes, 2);
        assert.equal(recaps, 2);
        console.log('Passed simulated Spotify authorization, cold reopen, silent refresh, token retention and revocation.');
      }
      await setup.close();
      console.log('Passed setup UI: confirmation, work hours, meal and workout preferences, habit, optional budget and savings transfer.');
    }
    assert.deepEqual(errors, []);
    console.log('Passed app flow: double-tap, offline reload, all five surfaces, second session, offline undo and unrelated snack preserved.');
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => { if (!process.argv.includes('--serve')) server.close(); });
