/**
 * Adhkar used by the post-prayer flow, the morning/evening deck and the mood-based reset.
 * Kept to well-known, authenticated wording; references are given on each card.
 */
export interface Dhikr {
  id: string
  ar: string
  en: string
  /** how many times to repeat */
  count: number
  ref: string
}

const AYAT_AL_KURSI: Dhikr = {
  id: 'kursi',
  ar: 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُۥ مَا فِى ٱلسَّمَٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۗ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَىْءٍ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا ۚ وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ',
  en: 'Ayat al-Kursi: “Allah, there is no god but He, the Ever-Living, the Sustainer of all…”',
  count: 1,
  ref: 'Al-Baqarah 2:255',
}

const QULS: Dhikr = {
  id: 'quls',
  ar: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ ۝ ٱللَّهُ ٱلصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ',
  en: 'Recite Al-Ikhlas, then Al-Falaq and An-Nas.',
  count: 3,
  ref: 'Abu Dawud, Tirmidhi',
}

/** After every fard prayer (Sahih Muslim). */
export const AFTER_SALAH: Dhikr[] = [
  { id: 'istighfar', ar: 'أَسْتَغْفِرُ ٱللَّهَ', en: 'I seek Allah’s forgiveness.', count: 3, ref: 'Muslim' },
  { id: 'salam', ar: 'ٱللَّهُمَّ أَنْتَ ٱلسَّلَامُ وَمِنْكَ ٱلسَّلَامُ، تَبَارَكْتَ يَا ذَا ٱلْجَلَالِ وَٱلْإِكْرَامِ', en: 'O Allah, You are Peace and from You is peace. Blessed are You, O Owner of majesty and honour.', count: 1, ref: 'Muslim' },
  AYAT_AL_KURSI,
  { id: 'subhan', ar: 'سُبْحَانَ ٱللَّهِ', en: 'Glory be to Allah.', count: 33, ref: 'Muslim' },
  { id: 'hamd', ar: 'ٱلْحَمْدُ لِلَّهِ', en: 'All praise is for Allah.', count: 33, ref: 'Muslim' },
  { id: 'akbar', ar: 'ٱللَّهُ أَكْبَرُ', en: 'Allah is the Greatest.', count: 33, ref: 'Muslim' },
  { id: 'tahlil', ar: 'لَا إِلَٰهَ إِلَّا ٱللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ', en: 'None has the right to be worshipped but Allah alone… and He is able to do all things.', count: 1, ref: 'Muslim' },
]

const COMMON_MORNING_EVENING: Dhikr[] = [
  AYAT_AL_KURSI,
  QULS,
  { id: 'bismillah', ar: 'بِسْمِ ٱللَّهِ ٱلَّذِي لَا يَضُرُّ مَعَ ٱسْمِهِ شَيْءٌ فِي ٱلْأَرْضِ وَلَا فِي ٱلسَّمَاءِ وَهُوَ ٱلسَّمِيعُ ٱلْعَلِيمُ', en: 'In the name of Allah, with whose name nothing on earth or in the heavens can cause harm. He is the All-Hearing, All-Knowing.', count: 3, ref: 'Abu Dawud, Tirmidhi' },
  { id: 'radiitu', ar: 'رَضِيتُ بِٱللَّهِ رَبًّا، وَبِٱلْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا', en: 'I am pleased with Allah as my Lord, Islam as my religion and Muhammad ﷺ as my Prophet.', count: 3, ref: 'Abu Dawud' },
  { id: 'hasbiya', ar: 'حَسْبِيَ ٱللَّهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ ٱلْعَرْشِ ٱلْعَظِيمِ', en: 'Allah is sufficient for me; there is no god but He. In Him I trust, and He is Lord of the Mighty Throne.', count: 7, ref: 'At-Tawbah 9:129 · Abu Dawud' },
  { id: 'subhanbihamdihi', ar: 'سُبْحَانَ ٱللَّهِ وَبِحَمْدِهِ', en: 'Glory be to Allah and praise be to Him.', count: 100, ref: 'Muslim' },
]

export const MORNING: Dhikr[] = [
  { id: 'bika-asbahna', ar: 'ٱللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ ٱلنُّشُورُ', en: 'O Allah, by You we enter the morning and by You the evening, by You we live and die, and to You is the resurrection.', count: 1, ref: 'Tirmidhi' },
  ...COMMON_MORNING_EVENING,
]

export const EVENING: Dhikr[] = [
  { id: 'bika-amsayna', ar: 'ٱللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ ٱلْمَصِيرُ', en: 'O Allah, by You we enter the evening and by You the morning, by You we live and die, and to You is the return.', count: 1, ref: 'Tirmidhi' },
  ...COMMON_MORNING_EVENING,
  { id: 'kalimat', ar: 'أَعُوذُ بِكَلِمَاتِ ٱللَّهِ ٱلتَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ', en: 'I seek refuge in the perfect words of Allah from the evil of what He has created.', count: 3, ref: 'Muslim' },
]

/** "How do I feel right now?" — one verse, one dua, one short dhikr. */
export interface Mood {
  id: string
  icon: string
  label: string
  verse: { ar: string; en: string; ref: string }
  dua: { ar: string; en: string; ref: string }
  dhikr: Dhikr
}
export const MOODS: Mood[] = [
  {
    id: 'anxious', icon: '😟', label: 'Anxious',
    verse: { ar: 'أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ', en: 'Surely in the remembrance of Allah do hearts find rest.', ref: 'Ar-Ra‘d 13:28' },
    dua: { ar: 'حَسْبُنَا ٱللَّهُ وَنِعْمَ ٱلْوَكِيلُ', en: 'Allah is sufficient for us, and He is the best Disposer of affairs.', ref: 'Al ‘Imran 3:173' },
    dhikr: { id: 'hawqala', ar: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّهِ', en: 'There is no power and no strength except with Allah.', count: 33, ref: 'Bukhari, Muslim' },
  },
  {
    id: 'sad', icon: '😔', label: 'Sad',
    verse: { ar: 'لَا تَحْزَنْ إِنَّ ٱللَّهَ مَعَنَا', en: 'Do not grieve; indeed Allah is with us.', ref: 'At-Tawbah 9:40' },
    dua: { ar: 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ ٱلظَّالِمِينَ', en: 'There is no god but You, glory be to You; I was among the wrongdoers. (Dua of Yunus)', ref: 'Al-Anbiya 21:87' },
    dhikr: { id: 'istighfar-mood', ar: 'أَسْتَغْفِرُ ٱللَّهَ', en: 'I seek Allah’s forgiveness.', count: 33, ref: 'Bukhari' },
  },
  {
    id: 'grateful', icon: '🤲', label: 'Grateful',
    verse: { ar: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ', en: 'If you are grateful, I will surely increase you.', ref: 'Ibrahim 14:7' },
    dua: { ar: 'ٱللَّهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ', en: 'O Allah, help me to remember You, thank You and worship You well.', ref: 'Abu Dawud' },
    dhikr: { id: 'hamd-mood', ar: 'ٱلْحَمْدُ لِلَّهِ', en: 'All praise is for Allah.', count: 33, ref: 'Muslim' },
  },
  {
    id: 'tired', icon: '😮‍💨', label: 'Tired',
    verse: { ar: 'إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا', en: 'Indeed, with hardship comes ease.', ref: 'Ash-Sharh 94:6' },
    dua: { ar: 'رَبَّنَا آتِنَا فِي ٱلدُّنْيَا حَسَنَةً وَفِي ٱلْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ ٱلنَّارِ', en: 'Our Lord, give us good in this world and good in the Hereafter, and protect us from the Fire.', ref: 'Al-Baqarah 2:201' },
    dhikr: { id: 'subhan-mood', ar: 'سُبْحَانَ ٱللَّهِ', en: 'Glory be to Allah. (The Prophet ﷺ taught this to Fatimah for strength.)', count: 33, ref: 'Bukhari, Muslim' },
  },
  {
    id: 'guidance', icon: '🧭', label: 'Seeking guidance',
    verse: { ar: 'ٱهْدِنَا ٱلصِّرَاطَ ٱلْمُسْتَقِيمَ', en: 'Guide us to the straight path.', ref: 'Al-Fatihah 1:6' },
    dua: { ar: 'رَبِّ زِدْنِي عِلْمًا', en: 'My Lord, increase me in knowledge.', ref: 'Ta-Ha 20:114' },
    dhikr: { id: 'hayy', ar: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ', en: 'O Ever-Living, O Sustainer, in Your mercy I seek relief.', count: 10, ref: 'Tirmidhi' },
  },
  {
    id: 'angry', icon: '😤', label: 'Angry',
    verse: { ar: 'وَٱلْكَاظِمِينَ ٱلْغَيْظَ وَٱلْعَافِينَ عَنِ ٱلنَّاسِ', en: 'Those who restrain anger and pardon people. And Allah loves the doers of good.', ref: 'Al ‘Imran 3:134' },
    dua: { ar: 'أَعُوذُ بِٱللَّهِ مِنَ ٱلشَّيْطَانِ ٱلرَّجِيمِ', en: 'I seek refuge in Allah from Satan, the accursed. (Taught by the Prophet ﷺ for anger.)', ref: 'Bukhari, Muslim' },
    dhikr: { id: 'istighfar-anger', ar: 'أَسْتَغْفِرُ ٱللَّهَ', en: 'I seek Allah’s forgiveness.', count: 10, ref: 'Bukhari' },
  },
]
