export const RAKAH = [
  { prayer: 'fajr', before: 2, fard: 2, after: 0 },
  { prayer: 'dhuhr', before: 4, fard: 4, after: 2 },
  { prayer: 'asr', before: 0, fard: 4, after: 0 },
  { prayer: 'maghrib', before: 0, fard: 3, after: 2 },
  { prayer: 'isha', before: 0, fard: 4, after: 2, note: '+ Witr' },
] as const

export const WUDU_STEPS = [
  { t: 'Intention & Bismillah', d: 'Make the intention in your heart and say “Bismillah”.' },
  { t: 'Wash hands', d: 'Wash both hands up to the wrists three times.' },
  { t: 'Mouth & nose', d: 'Rinse the mouth and the nose three times each.' },
  { t: 'Face', d: 'Wash the whole face three times, from forehead to chin and ear to ear.' },
  { t: 'Arms', d: 'Wash the right arm, then the left, up to and including the elbows, three times.' },
  { t: 'Head & ears', d: 'Wipe over the head with wet hands, then wipe the ears.' },
  { t: 'Feet', d: 'Wash the right foot, then the left, up to and including the ankles, three times.' },
]

export const SALAH_STEPS = [
  { t: 'Niyyah (intention)', d: 'Face the Qibla and intend in your heart which prayer you are praying.', ar: '' },
  { t: 'Takbir', d: 'Raise your hands and say:', ar: 'اللَّهُ أَكْبَرُ' },
  { t: 'Qiyam (standing)', d: 'Recite Surah al-Fatihah, then another short surah in the first two rak‘ahs.', ar: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ' },
  { t: 'Ruku‘ (bowing)', d: 'Bow with hands on knees and say three times:', ar: 'سُبْحَانَ رَبِّيَ الْعَظِيمِ' },
  { t: 'I‘tidal (rising)', d: 'Stand up straight saying:', ar: 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ، رَبَّنَا وَلَكَ الْحَمْدُ' },
  { t: 'Sujud (prostration)', d: 'Prostrate on forehead, nose, palms, knees and toes, and say three times:', ar: 'سُبْحَانَ رَبِّيَ الْأَعْلَى' },
  { t: 'Sitting', d: 'Sit briefly between the two prostrations:', ar: 'رَبِّ اغْفِرْ لِي' },
  { t: 'Second sujud', d: 'Prostrate again. This completes one rak‘ah.', ar: 'سُبْحَانَ رَبِّيَ الْأَعْلَى' },
  { t: 'Tashahhud', d: 'After every two rak‘ahs and at the end, sit and recite the tashahhud, and at the end the salawat on the Prophet ﷺ.', ar: 'التَّحِيَّاتُ لِلَّهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ' },
  { t: 'Taslim', d: 'Turn your face to the right, then to the left, saying:', ar: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ' },
]
