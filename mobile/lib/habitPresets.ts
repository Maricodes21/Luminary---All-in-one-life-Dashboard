import type { IconName } from '@/components/ui/Icon';
import type { HabitSchedule } from '@/stores/useProductionStore';

export const habitCategories = ['Morning', 'Afternoon', 'Evening', 'Work', 'Body', 'Mind', 'Home', 'Money', 'Sleep', 'Social'] as const;
export type HabitCategory = typeof habitCategories[number];

type PresetGroup = {
  icon: IconName;
  timeWindow: HabitSchedule['timeWindow'];
  names: readonly string[];
};

export const habitPresets: Record<HabitCategory, PresetGroup> = {
  Morning: {
    icon: 'sparkles',
    timeWindow: 'morning',
    names: [
      'Spend 10 minutes outside before checking your phone',
      'Drink a glass of water after waking',
      'Plan one priority',
      'Eat breakfast',
      'Step outside for daylight',
      'Block 25 minutes for your most important task',
      'Stretch for 2 minutes after waking',
      'Fill a water bottle',
      'Keep the phone away until breakfast',
      'Write a short to-do list',
    ],
  },
  Afternoon: {
    icon: 'sun',
    timeWindow: 'day',
    names: [
      'Take a short walk after lunch',
      'Refill your water bottle at lunch',
      'Eat a piece of fruit',
      'Take a screen break',
      'Check in on your top priority',
      'Stretch your hips and neck',
    ],
  },
  Evening: {
    icon: 'moon',
    timeWindow: 'evening',
    names: [
      'Prepare breakfast the night before',
      'Pack lunch for tomorrow',
      'Lay out tomorrow’s clothes',
      'Write down tomorrow’s first task',
      'Note one thing that went well',
      'Put screens away before bed',
    ],
  },
  Work: {
    icon: 'briefcase',
    timeWindow: 'work',
    names: [
      'Start work with one task',
      'Block 25 minutes for your most important task',
      'Take a screen break',
      'Stand up between meetings',
      'Clear your desk before finishing work',
      'Write down the next step before signing off',
    ],
  },
  Body: {
    icon: 'health',
    timeWindow: 'day',
    names: [
      'Walk for 10 minutes',
      'Stretch your hips and neck',
      'Take the stairs',
      'Stand up and stretch at lunch',
      'Ride a bike for 20 minutes',
      'Do 10 bodyweight squats',
      'Practise yoga for 5 minutes',
      'Eat a piece of fruit',
      'Add vegetables to lunch',
      'Take a short walk after lunch',
      'Refill your water bottle at lunch',
      'Complete one planned strength session',
    ],
  },
  Mind: {
    icon: 'journal',
    timeWindow: 'anytime',
    names: [
      'Read ten pages',
      'Write one sentence in your journal',
      'Sit quietly for 2 minutes',
      'Write down one thing you learned and how you’ll use it',
      'Note one thing that went well',
      'Name how you’re feeling',
      'Spend 10 minutes on a hobby',
      'Write down what’s on your mind',
      'Draw one small sketch',
      'Learn a word in another language',
      'Read for 20 minutes with notifications off',
      'Do one task with notifications off',
    ],
  },
  Home: {
    icon: 'home',
    timeWindow: 'evening',
    names: [
      'Tidy one room',
      'Wash the dishes after dinner',
      'Clear the kitchen counter',
      'Put away five things',
      'Pack lunch for tomorrow',
      'Lay out tomorrow’s clothes',
      'Put clothes in the laundry basket',
      'Hang up coats and bags',
      'Add missing groceries to the list',
      'Wipe down the dining table',
      'Cook a meal at home',
      'Spend 15 minutes on a home project you’ve been putting off',
    ],
  },
  Money: {
    icon: 'money',
    timeWindow: 'evening',
    names: [
      'Log one expense',
      'Review what you can spend before your next payday',
      'Plan tomorrow’s spending',
      'Move your planned amount into savings',
      'Check for bills due this week',
      'Review today’s purchases',
      'Check progress on one savings goal',
      'Put one purchase on a wait list',
      'Set a grocery spending limit before shopping',
      'Plan spending before grocery shopping',
      'Categorize one expense',
      'Check which subscriptions renew soon',
    ],
  },
  Sleep: {
    icon: 'clock',
    timeWindow: 'evening',
    names: [
      'Water before bed',
      'Put screens away before bed',
      'Dim the lights before bed',
      'Start winding down 30 minutes before bed',
      'Charge your phone outside the bedroom',
      'Read a few pages before bed',
      'Switch on Do Not Disturb',
      'Write down tomorrow’s first task',
      'Start your bedtime routine on time',
      'Close the bedroom curtains',
      'Floss before bed',
      'Keep the same wake-up time',
    ],
  },
  Social: {
    icon: 'heart',
    timeWindow: 'anytime',
    names: [
      'Check in with a friend',
      'Call someone you care about',
      'Send a thank-you message',
      'Reply to a message you left open',
      'Invite someone for a walk',
      'Share a photo with a friend',
      'Ask someone how their day went',
      'Greet a neighbour',
      'Take a phone-free meal with someone',
      'Offer someone a hand',
      'Give someone a specific compliment',
      'Make time for a chat',
    ],
  },
};

export function starterHabitsForGoal(title: string): readonly string[] {
  const name = title.toLowerCase();
  if (/sleep|bed|rest/.test(name)) return [
    'Start winding down 30 minutes before bed', 'Charge your phone outside the bedroom', 'Keep the same wake-up time',
  ];
  if (/money|sav(ing|e)|budget|spend/.test(name)) return [
    'Log one expense', 'Plan tomorrow’s spending', 'Move your planned amount into savings',
  ];
  if (/read|learn|focus|mind/.test(name)) return [
    'Read ten pages', 'Read for 20 minutes with notifications off', 'Write down one thing you learned and how you’ll use it',
  ];
  if (/food|meal|cook|eat|nutrition/.test(name)) return [
    'Eat breakfast', 'Cook a meal at home', 'Add vegetables to lunch',
  ];
  if (/water|hydrat/.test(name)) return ['Drink a glass of water after waking', 'Refill your water bottle at lunch'];
  return ['Walk for 10 minutes', 'Write a short journal entry', 'Block 25 minutes for your most important task'];
}
