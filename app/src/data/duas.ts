import type { Ayah, Dua } from '../lib/types'

export const DUA_CATEGORIES = ['Salah', 'Morning & evening', 'Daily life', 'Family', 'Quranic'] as const

export const DUAS: Dua[] = [
  { id: 'after-adhan', category: 'Salah', title: 'After the adhan', arabic: 'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ', translit: 'Allahumma rabba hadhihi-d-da‘wati-t-tammah, wa-s-salati-l-qa’imah, ati Muhammadan al-wasilata wa-l-fadilah, wab‘ath-hu maqaman mahmudan alladhi wa‘adtah', meaning: 'O Allah, Lord of this perfect call and the prayer about to be established, grant Muhammad the intercession and the virtue, and raise him to the praised station You promised him.', ref: 'Sahih al-Bukhari 614' },
  { id: 'after-salah', category: 'Salah', title: 'After salah', arabic: 'أَسْتَغْفِرُ اللَّهَ (٣) ، اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ', translit: 'Astaghfirullah (3x). Allahumma anta-s-salam wa minka-s-salam, tabarakta ya dha-l-jalali wa-l-ikram', meaning: 'I seek Allah’s forgiveness (3 times). O Allah, You are Peace and from You is peace. Blessed are You, Owner of majesty and honour.', ref: 'Sahih Muslim 591' },
  { id: 'iqamah', category: 'Salah', title: 'To be steadfast in prayer', arabic: 'رَبِّ اجْعَلْنِي مُقِيمَ الصَّلَاةِ وَمِن ذُرِّيَّتِي ۚ رَبَّنَا وَتَقَبَّلْ دُعَاءِ', translit: 'Rabbi-j‘alni muqima-s-salati wa min dhurriyyati, rabbana wa taqabbal du‘a’', meaning: 'My Lord, make me one who establishes prayer, and from my descendants. Our Lord, accept my supplication.', ref: 'Qur’an 14:40' },
  { id: 'masjid-enter', category: 'Salah', title: 'Entering the masjid', arabic: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ', translit: 'Allahumma-ftah li abwaba rahmatik', meaning: 'O Allah, open for me the doors of Your mercy.', ref: 'Sahih Muslim 713' },
  { id: 'masjid-leave', category: 'Salah', title: 'Leaving the masjid', arabic: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ', translit: 'Allahumma inni as’aluka min fadlik', meaning: 'O Allah, I ask You from Your bounty.', ref: 'Sahih Muslim 713' },
  { id: 'waking', category: 'Morning & evening', title: 'Upon waking up', arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ', translit: 'Alhamdu lillahi-lladhi ahyana ba‘da ma amatana wa ilayhi-n-nushur', meaning: 'All praise is for Allah who gave us life after causing us to die, and to Him is the resurrection.', ref: 'Sahih al-Bukhari 6312' },
  { id: 'sleeping', category: 'Morning & evening', title: 'Before sleeping', arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', translit: 'Bismika Allahumma amutu wa ahya', meaning: 'In Your name, O Allah, I die and I live.', ref: 'Sahih al-Bukhari 6312' },
  { id: 'eat-before', category: 'Daily life', title: 'Before eating', arabic: 'بِسْمِ اللَّهِ', translit: 'Bismillah', meaning: 'In the name of Allah.', ref: 'Sunan Abi Dawud 3767' },
  { id: 'eat-after', category: 'Daily life', title: 'After eating', arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَذَا وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ', translit: 'Alhamdu lillahi-lladhi at‘amani hadha wa razaqanihi min ghayri hawlin minni wa la quwwah', meaning: 'All praise is for Allah who fed me this and provided it for me without any might or power from me.', ref: 'Sunan Abi Dawud 4023' },
  { id: 'leave-home', category: 'Daily life', title: 'Leaving home', arabic: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', translit: 'Bismillah, tawakkaltu ‘ala-llah, wa la hawla wa la quwwata illa billah', meaning: 'In the name of Allah, I place my trust in Allah, and there is no might nor power except with Allah.', ref: 'Sunan Abi Dawud 5095' },
  { id: 'travel', category: 'Daily life', title: 'When travelling', arabic: 'سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ', translit: 'Subhana-lladhi sakhkhara lana hadha wa ma kunna lahu muqrinin, wa inna ila rabbina lamunqalibun', meaning: 'Glory be to Him who has subjected this to us, and we could never have it by our efforts. And to our Lord we will surely return.', ref: 'Qur’an 43:13-14' },
  { id: 'parents', category: 'Family', title: 'For parents', arabic: 'رَّبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا', translit: 'Rabbi-rhamhuma kama rabbayani saghira', meaning: 'My Lord, have mercy on them as they raised me when I was small.', ref: 'Qur’an 17:24' },
  { id: 'spouse-children', category: 'Family', title: 'For spouse and children', arabic: 'رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا', translit: 'Rabbana hab lana min azwajina wa dhurriyyatina qurrata a‘yunin waj‘alna lil-muttaqina imama', meaning: 'Our Lord, grant us from our spouses and children comfort to our eyes, and make us leaders of the righteous.', ref: 'Qur’an 25:74' },
  { id: 'both-worlds', category: 'Quranic', title: 'Good in both worlds', arabic: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', translit: 'Rabbana atina fi-d-dunya hasanatan wa fi-l-akhirati hasanatan wa qina ‘adhaba-n-nar', meaning: 'Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.', ref: 'Qur’an 2:201' },
  { id: 'knowledge', category: 'Quranic', title: 'For knowledge', arabic: 'رَّبِّ زِدْنِي عِلْمًا', translit: 'Rabbi zidni ‘ilma', meaning: 'My Lord, increase me in knowledge.', ref: 'Qur’an 20:114' },
  { id: 'distress', category: 'Quranic', title: 'In distress (Dua of Yunus)', arabic: 'لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ', translit: 'La ilaha illa anta subhanaka inni kuntu mina-z-zalimin', meaning: 'There is no god but You. Glory be to You. Indeed, I have been of the wrongdoers.', ref: 'Qur’an 21:87' },
]

export const AYAHS: Ayah[] = [
  { arabic: 'وَأَقِمِ الصَّلَاةَ لِذِكْرِي', meaning: 'And establish prayer for My remembrance.', ref: 'Qur’an 20:14' },
  { arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا اسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ', meaning: 'O you who believe, seek help through patience and prayer. Indeed, Allah is with the patient.', ref: 'Qur’an 2:153' },
  { arabic: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ', meaning: 'Surely, in the remembrance of Allah do hearts find rest.', ref: 'Qur’an 13:28' },
  { arabic: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا', meaning: 'So surely with hardship comes ease.', ref: 'Qur’an 94:5' },
  { arabic: 'وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ', meaning: 'And when My servants ask you about Me, indeed I am near.', ref: 'Qur’an 2:186' },
  { arabic: 'إِنَّ الصَّلَاةَ تَنْهَىٰ عَنِ الْفَحْشَاءِ وَالْمُنكَرِ', meaning: 'Indeed, prayer prohibits immorality and wrongdoing.', ref: 'Qur’an 29:45' },
  { arabic: 'فَاذْكُرُونِي أَذْكُرْكُمْ', meaning: 'So remember Me; I will remember you.', ref: 'Qur’an 2:152' },
  { arabic: 'وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ', meaning: 'And whoever relies upon Allah, then He is sufficient for him.', ref: 'Qur’an 65:3' },
  { arabic: 'وَأْمُرْ أَهْلَكَ بِالصَّلَاةِ وَاصْطَبِرْ عَلَيْهَا', meaning: 'And enjoin prayer upon your family and be steadfast in it.', ref: 'Qur’an 20:132' },
  { arabic: 'قَدْ أَفْلَحَ الْمُؤْمِنُونَ ۝ الَّذِينَ هُمْ فِي صَلَاتِهِمْ خَاشِعُونَ', meaning: 'Successful indeed are the believers, those who are humble in their prayers.', ref: 'Qur’an 23:1-2' },
]

export function ayahForToday(extra: Ayah[] = []) {
  const all = [...AYAHS, ...extra]
  const day = Math.floor(Date.now() / 86400000)
  return all[day % all.length]
}
