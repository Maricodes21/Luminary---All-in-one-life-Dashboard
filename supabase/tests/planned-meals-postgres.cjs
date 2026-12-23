// Run against an isolated database with PGlite installed. Set PGLITE_MODULE to
// the package path when it is installed outside the repository.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const migrations = path.resolve(__dirname, '../migrations');
const sql = (name) => fs.readFileSync(path.join(migrations, name), 'utf8');
const owner = '10000000-0000-0000-0000-000000000001';
const other = '10000000-0000-0000-0000-000000000002';
const occurrence = '10000000-0000-0000-0000-000000000003';
const plan = '10000000-0000-0000-0000-000000000004';
const first = '10000000-0000-0000-0000-000000000005';
const second = '10000000-0000-0000-0000-000000000006';
const third = '10000000-0000-0000-0000-000000000007';

async function run() {
  const db = new PGlite();
  try {
    await db.exec("create role authenticated; create role anon; create schema auth; create table auth.users(id uuid primary key); grant usage on schema auth to authenticated;");
    await db.exec("create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;");
    await db.query('insert into auth.users values ($1), ($2)', [owner, other]);
    await db.exec(sql('0006_phase3_and_4_schema.sql').match(/create table public\.meals \([\s\S]+?with check \(user_id = auth\.uid\(\)\);/)[0]);
    await db.exec(sql('0007_production_modules.sql').match(/create table if not exists public\.meal_plans \([\s\S]+?with check \(user_id = auth\.uid\(\)\);/)[0]);
    const initial = sql('20260713192430_personalized_meals.sql');
    await db.exec(initial.match(/alter table public\.meals[\s\S]+?add column if not exists image_path text;/)[0]);
    await db.exec(initial.match(/create table if not exists public\.meal_plan_entries \([\s\S]+?(?=\n-- Preserve)/)[0]);
    const provenance = sql('20260921090000_meal_food_provenance.sql');
    await db.exec(provenance.match(/alter table public\.meals[\s\S]+?check \(jsonb_typeof\(components\) = 'array'\);/)[0]);
    await db.exec('grant select, insert, update, delete on meals, meal_plans, meal_plan_entries to authenticated;');
    await db.exec(sql('20261223112000_optional_meal_plan_targets.sql'));
    await db.exec(sql('20261223124500_planned_meal_logs.sql'));
    await db.exec(sql('20261223130000_meal_plan_period.sql'));
    await db.exec(sql('20261223140000_tracker_preferences.sql'));
    await db.query("insert into meal_plans(id, user_id, week_of) values ($1, $2, '2026-12-21')", [plan, owner]);
    await db.query("insert into meal_plan_entries(id, plan_id, user_id, local_date, meal_type) values ($1, $2, $3, '2026-12-23', 'lunch')", [occurrence,plan,owner]);
    await db.exec('set role authenticated');
    const signIn = async (account) => db.query("select set_config('request.jwt.claim.sub', $1, false)", [account]);
    await signIn(owner);
    const month = await db.query("insert into meal_plans (week_of, period_days, protein_target_g) values ('2027-01-01', 31, 100) returning period_days, calorie_target", []);
    assert.deepEqual(month.rows, [{ period_days: 31, calorie_target: null }]);
    const log = (id) => db.query('select id, plan_entry_id from confirm_planned_meal($1)', [{
      id, plan_entry_id: occurrence, user_id: other, meal_date: '2026-12-23',
      consumed_at: '2026-12-23T12:00:00Z', timezone: 'Africa/Johannesburg', meal_type: 'lunch',
      serving_quantity: 1, serving_unit: 'serving', calories: 480, name: 'Lunch bowl', source: 'curated',
    }]);
    const remove = async (id) =>
      (await db.query('select remove_planned_meal($1) as removed', [id])).rows[0].removed;
    const visible = async () => (await db.query('select id from meals order by id')).rows.map((item) => item.id);
    await signIn(owner);
    assert.deepEqual((await log(first)).rows.map((m) => m.id), [first]);
    assert.deepEqual((await log(first)).rows.map((m) => m.id), [first]);
    assert.deepEqual((await log(second)).rows.map((m) => m.id), [first]);
    await signIn(other);
    assert.deepEqual(await visible(), []);
    assert.equal(await remove(first), false);
    const otherLog = await log('10000000-0000-0000-0000-000000000008');
    assert.equal(otherLog.rows[0].plan_entry_id, null);
    await signIn(owner);
    assert.equal(await remove(first), true);
    assert.deepEqual(await visible(), []);
    assert.deepEqual((await log(first)).rows, []);
    assert.deepEqual((await log(second)).rows, []);
    assert.deepEqual((await log(third)).rows.map((m) => m.id), [third]);
    assert.equal(await remove(first), false);
    assert.deepEqual(await visible(), [third]);
    await db.query("select save_tracker_preference('meals', $1, '2026-12-23T15:00:00Z')", [{ servings: 2 }]);
    await db.query("select save_tracker_preference('meals', $1, '2026-12-23T14:00:00Z')", [{ servings: 1 }]);
    const pref = await db.query("select settings from tracker_preferences where section = 'meals'");
    assert.equal(pref.rows[0].settings.servings, 2);
    await signIn(other);
    assert.deepEqual((await db.query("select settings from tracker_preferences")).rows, []);
    await assert.rejects(db.query("insert into tracker_preferences (user_id, section, settings, revision) values ($1,'work','{}',now())",[owner]), /row-level security/);
    console.log('Passed PostgreSQL checks for confirmation, retry, competing confirmation, owner isolation, undo and relog.');
  } finally {
    await db.close();
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
