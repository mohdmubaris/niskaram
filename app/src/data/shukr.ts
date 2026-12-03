/** Gentle gratitude (shukr) reminders, rotated daily. */
export const SHUKR_MESSAGES = [
  'Pause for a moment. Name three blessings Allah gave you today and say Alhamdulillah 🤲',
  '“If you are grateful, I will surely increase you.” (Qur’an 14:7) What are you thankful for today?',
  'Your health, your family, your next breath: all from Allah. Say Alhamdulillah 🌿',
  'Before you sleep, thank Allah for one small thing that made you smile today 🌙',
  'Gratitude turns what we have into enough. Alhamdulillah ala kulli hal ✨',
  'Call or message someone you love and thank them. Thanking people is part of thanking Allah 💚',
  'Look at those who have less, not more. Count your blessings and say Alhamdulillah 🤍',
]

export const MORNING_MESSAGES = [
  'Alhamdulillah for a new day. Start it with Bismillah ☀️',
  'A new morning is a new chance. Say: Alhamdulillahilladhi ahyana 🌅',
  'Morning adhkar take five minutes and protect your whole day 🌿',
]

export const pickForDay = <T,>(list: T[], offset = 0) => list[(Math.floor(Date.now() / 86400000) + offset) % list.length]

/** Shown when someone logs a prayer: a kind reminder to answer honestly, with no shame in "not yet". */
export const HONESTY_NOTES = [
  'Allah sees what no one else sees. Answer honestly, this is between you and Him 🤍',
  '“Does he not know that Allah sees?” (Al-‘Alaq 96:14). Be truthful, even when the answer is “not yet”.',
  'Honesty is worship too. If you haven’t prayed yet, there’s still time to go now.',
  '“He knows what the eyes steal and what the hearts conceal.” (Ghafir 40:19). Tell the truth, He loves the truthful.',
  'No one is judging you here. Allah is the Most Merciful, so be honest and keep trying 🌿',
]

/** Gentle nudges shown with the "Have you prayed?" check-in. */
export const CHECK_QUOTES = [
  'Allah is always watching over you. A few minutes for Him brings peace to your whole day.',
  'Salah is your meeting with Allah. He is waiting for you 🤍',
  'Just a few minutes. Make wudu, stand, and talk to your Lord.',
  '“Indeed, prayer prohibits immorality and wrongdoing.” (29:45)',
  'The first thing asked on the Day of Judgement is the salah. Don’t let it slip today.',
  'Your phone can wait. Allah’s call is the best appointment of your day.',
  'Every sajdah brings you closer to Allah. Go and get closer 🌿',
]
