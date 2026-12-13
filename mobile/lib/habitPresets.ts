import type { IconName } from '@/components/ui/Icon';
import type { HabitSchedule } from '@/stores/useProductionStore';

export const habitCategories = ['Morning', 'Body', 'Mind', 'Home', 'Money', 'Sleep', 'Social'] as const;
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
      'Open the curtains',
      'Drink a glass of water after waking',
      'Make the bed',
      'Plan one priority',
      'Eat breakfast',
      'Step outside for daylight',
      'Check today’s calendar',
      'Stretch for 2 minutes after waking',
      'Fill a water bottle',
      'Keep the phone away until breakfast',
      'Write a short to-do list',
      'Start work with one task',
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
      'Go for an easy bike ride',
      'Do 10 bodyweight squats',
      'Practise yoga for 5 minutes',
      'Eat a piece of fruit',
      'Add vegetables to lunch',
      'Take a short walk after lunch',
      'Refill your water bottle at lunch',
      'Follow a short mobility routine',
    ],
  },
  Mind: {
    icon: 'journal',
    timeWindow: 'anytime',
    names: [
      'Read ten pages',
      'Write one sentence in your journal',
      'Sit quietly for 2 minutes',
      'Take three slow breaths',
      'Note one thing that went well',
      'Name how you’re feeling',
      'Spend 10 minutes on a hobby',
      'Write down what’s on your mind',
      'Draw one small sketch',
      'Learn a word in another language',
      'Read one poem',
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
      'Put keys back in their place',
    ],
  },
  Money: {
    icon: 'money',
    timeWindow: 'evening',
    names: [
      'Log one expense',
      'Check your account balance',
      'Plan tomorrow’s spending',
      'Put today’s receipts in one place',
      'Check for bills due this week',
      'Review today’s purchases',
      'Check progress on one savings goal',
      'Put one purchase on a wait list',
      'Check off a bill you paid',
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
      'Set an alarm for tomorrow',
      'Charge your phone outside the bedroom',
      'Read a few pages before bed',
      'Switch on Do Not Disturb',
      'Write down tomorrow’s first task',
      'Start your bedtime routine on time',
      'Close the bedroom curtains',
      'Floss before bed',
      'Put on pyjamas before winding down',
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
