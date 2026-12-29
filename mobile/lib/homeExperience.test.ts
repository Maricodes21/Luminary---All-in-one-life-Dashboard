import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const mobileRoot = path.resolve(__dirname, '..');

test('home Spotify recap matches the Luminary editorial card and keeps four tracks and artists', () => {
  const source = fs.readFileSync(
    path.join(mobileRoot, 'components/spotify/SpotifyDailyRecap.tsx'),
    'utf8',
  );

  assert.match(source, /LuminaryHomeRecap/);
  assert.match(source, /Listening today/);
  assert.match(source, /Listening tag/);
  assert.match(source, /topTracks\.slice\(0, 4\)/);
  assert.match(source, /topArtists\.slice\(0, 4\)/);
  assert.match(source, /tracks\.map\(\(track\) => track\.name\)\.join\(' · '\)/);
  assert.match(source, /artists\.map\(\(artist\) => artist\.name\)\.join\(' · '\)/);
  assert.match(source, /See listening detail/);
  assert.doesNotMatch(source, /compactTrackGrid|compactArtistRow|compactCenteredText/);
});

test('Today leads with its clock and quick actions and links Habits between Meals and Workouts', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'app/(tabs)/index.tsx'), 'utf8');
  assert.match(source, /isRitualCompletedForDate\(ritualSession, today\)/);
  assert.match(source, /<WorkspaceScreen compact title={greeting/);
  const sections = ['<DayArc', '>Quick log<', '>My trackers<', 'label="Meals"', 'label="Habits"', 'label="Workouts"', 'label="Budget"', 'label="Tasks and Notes"', 'label="Mood & music"', '>Listening today<', '>Evening check-in<'];
  let previous = -1;
  for (const section of sections) {
    const position = source.indexOf(section);
    assert.ok(position > previous, `${section} should follow the previous section`);
    previous = position;
  }
  assert.match(source, /Next planned/);
  assert.doesNotMatch(source, /Change workout time|Log planned meal/);
  assert.match(source, /habitDayLog\(habits, today\)/);
  assert.match(source, /label="Habits" onPress=\{\(\) => router\.push\('\/habits'\)/);
  assert.doesNotMatch(source, /Choose an action|scheduled\.slice/);
  assert.match(source, /Evening check-in/);
  assert.match(source, /isSpotifyRecapEligible\(recap\.data\)/);
  assert.match(source, /moodLabel=\{moodLabel\} onEditMood=\{editMood\}/);
  assert.doesNotMatch(source, /label="Journal"/);
  assert.match(source, /moodCheckins\.find/);
  assert.doesNotMatch(source, /confirmedMood=|moodSkipped=/);
  assert.match(source, /onOpenSummary=\{\(\) => router\.push\('\/music'\)\}/);
  assert.doesNotMatch(source, /ritualDoneToday = habits/);
});

test('Today opens listening details with a direct Spotify connection, settings and retry', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'app/(tabs)/index.tsx'), 'utf8');
  const music = fs.readFileSync(path.join(mobileRoot, 'app/music.tsx'), 'utf8');
  const profile = fs.readFileSync(path.join(mobileRoot, 'app/settings.tsx'), 'utf8');
  assert.match(source, /label="Mood & music" onPress=\{\(\) => router\.push\('\/music'\)\}/);
  assert.match(source, /No plays recorded today/);
  assert.match(music, /Connect Spotify/);
  assert.match(music, /onPress=\{\(\) => refetch\(\)\}/);
  assert.match(profile, /label="Spotify"/);
});

test('nightly ritual asks mood first, offers Journal, and keeps music as separate context', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'app/ritual/index.tsx'), 'utf8');
  const summary = fs.readFileSync(path.join(mobileRoot, 'app/ritual/summary.tsx'), 'utf8');
  const music = fs.readFileSync(path.join(mobileRoot, 'app/music.tsx'), 'utf8');

  assert.match(source, /Begin with how today felt/);
  assert.match(source, /Would you like to write about it\?/);
  assert.match(source, /Skip mood tonight/);
  assert.match(source, /setStage\('journal'\)/);
  assert.match(source, /completeSession\(summary\(\)\)/);
  assert.match(source, /Spotify recap/);
  assert.match(source, /isSpotifyRecapEligible/);
  assert.match(music, /Edit listening tag/);
  assert.doesNotMatch(source, /<RecapCard/);
  assert.match(source, /writeDailyRitualSession/);
  assert.doesNotMatch(summary, /reset\(\)/);
});

test('the habits hub offers one add path and keeps changes in habit details', () => {
  const hub = fs.readFileSync(path.join(mobileRoot, 'app/habits/index.tsx'), 'utf8');
  const detail = fs.readFileSync(path.join(mobileRoot, 'app/habits/[id].tsx'), 'utf8');
  const library = fs.readFileSync(path.join(mobileRoot, 'app/habits/library.tsx'), 'utf8');

  assert.equal((hub.match(/>Add habit</g) ?? []).length, 1);
  assert.match(hub, /Skip day/);
  assert.doesNotMatch(hub, /Browse library|\bRest\b|\bPause\b/);
  assert.match(detail, /label="Edit"/);
  assert.match(detail, /Replace from tomorrow/);
  assert.match(detail, /This removes the habit from today and future days/);
  assert.match(detail, /endHabit\(habitId, localDateKey\(new Date\(\)\)\)/);
  assert.doesNotMatch(detail, /Edit rhythm|>Direction</);
  assert.match(library, /habitCategories\.map/);
});

test('journal timeline spaces every card and exposes local and synced deletion', () => {
  const screen = fs.readFileSync(path.join(mobileRoot, 'app/(tabs)/journal.tsx'), 'utf8');
  const card = fs.readFileSync(path.join(mobileRoot, 'components/journal/EntryCard.tsx'), 'utf8');

  assert.match(screen, /timelineStack/);
  assert.match(screen, /gap:\s*spacing\.md/);
  assert.match(screen, /confirmLocalDelete/);
  assert.match(screen, /confirmRemoteDelete/);
  assert.match(card, /onDelete\??:/);
  assert.match(card, /accessibilityLabel="Delete journal entry"/);
});

test('journal keeps a continuous Cadence timeline with finite week and month paging', () => {
  const screen = fs.readFileSync(path.join(mobileRoot, 'app/(tabs)/journal.tsx'), 'utf8');

  assert.match(screen, /function PeriodNavigator/);
  assert.match(screen, /getPeriodRange/);
  assert.match(screen, /\['week', 'month'\]/);
  assert.ok(screen.indexOf('>New note<') < screen.indexOf('<PeriodNavigator'));
  assert.doesNotMatch(screen, /function DayBrowser|selectedDay/);
  assert.match(screen, /Another prompt/);
  assert.match(screen, />Free write</);
  assert.match(screen, />Journal</);
  assert.match(screen, /Open journal patterns/);
  assert.match(screen, /accessibilityLabel={`Older \${mode}`}/);
  assert.match(screen, /accessibilityLabel={`Newer \${mode}`}/);
});

test('journal delete confirmations identify local and synced entries', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'app/(tabs)/journal.tsx'), 'utf8');

  assert.match(source, /const confirmLocalDelete = \(entry:/);
  assert.match(source, /const confirmRemoteDelete = \(entry:/);
  assert.match(source, /entry\.title\?\.trim\(\) \|\| entry\.body\.trim\(\)\.slice\(0, 80\)/);
  assert.match(source, /confirmLocalDelete\(entry\)/);
  assert.match(source, /confirmRemoteDelete\(entry\)/);
});

test('health regenerates legacy workout plans before rendering numbered guidance', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'app/(tabs)/health.tsx'), 'utf8');

  assert.match(source, /hasExerciseInstructions\(exercise\)/);
  assert.match(source, /hasExerciseInstructions\(alternative\)/);
  assert.match(source, /typeof exercise\.instructions\.setup === 'string'/);
  assert.match(source, /buildWorkoutPlan\(\{/);
});
