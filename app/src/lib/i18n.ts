import { createContext, useContext } from 'react'

export type Lang = 'en' | 'ar' | 'ml'
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'العربية' },
  { code: 'ml', label: 'മലയാളം' },
]

// key: [English, Arabic, Malayalam]
const T = {
  appName: ['Niskaram', 'نِسكارَم', 'നിസ്കാരം'],
  tagline: ['Your family’s salah companion', 'رفيق صلاة عائلتك', 'നിങ്ങളുടെ കുടുംബത്തിന്റെ നിസ്കാര കൂട്ടുകാരൻ'],
  freeForever: ['100% free, forever. No ads.', 'مجاني ١٠٠٪ للأبد. بلا إعلانات.', '100% സൗജന്യം, എന്നും. പരസ്യങ്ങളില്ല.'],
  getStarted: ['Get started', 'ابدأ', 'തുടങ്ങാം'],
  continue: ['Continue', 'متابعة', 'തുടരുക'],
  skip: ['Skip for now', 'تخطَّ الآن', 'ഇപ്പോൾ വേണ്ട'],
  allow: ['Allow', 'السماح', 'അനുവദിക്കുക'],
  // onboarding
  permLocTitle: ['Prayer times for where you are', 'أوقات الصلاة حيث تكون', 'നിങ്ങളുള്ള സ്ഥലത്തെ നിസ്കാര സമയം'],
  permLocBody: ['We use your location only to calculate prayer times and the Qibla. It never leaves your device except to find your city name.', 'نستخدم موقعك فقط لحساب أوقات الصلاة والقبلة.', 'നിസ്കാര സമയവും ഖിബ്‌ലയും കണക്കാക്കാൻ മാത്രമാണ് ലൊക്കേഷൻ ഉപയോഗിക്കുന്നത്.'],
  permNotifTitle: ['Gentle reminders before each prayer', 'تذكير لطيف قبل كل صلاة', 'ഓരോ നിസ്കാരത്തിനും മുമ്പ് ഓർമ്മപ്പെടുത്തൽ'],
  permNotifBody: ['Get a reminder a few minutes before each prayer, and at the adhan time.', 'تذكير قبل الصلاة ببضع دقائق وعند الأذان.', 'നിസ്കാരത്തിന് കുറച്ച് മിനിറ്റ് മുമ്പും ബാങ്ക് സമയത്തും ഓർമ്മപ്പെടുത്തും.'],
  permUsageTitle: ['Screen time for family', 'وقت الشاشة للعائلة', 'കുടുംബത്തിനായി സ്ക്രീൻ സമയം'],
  permUsageBody: ['On Android, usage access lets parents set screen timers and a “time for salah” lock for children.', 'على أندرويد، يتيح الوصول إلى الاستخدام للوالدين ضبط مؤقتات الشاشة للأطفال.', 'ആൻഡ്രോയിഡിൽ, കുട്ടികൾക്ക് സ്ക്രീൻ ടൈമറും നിസ്കാര ലോക്കും സജ്ജമാക്കാൻ ഇത് സഹായിക്കുന്നു.'],
  // auth
  signIn: ['Sign in', 'تسجيل الدخول', 'സൈൻ ഇൻ'],
  signUp: ['Create account', 'إنشاء حساب', 'അക്കൗണ്ട് ഉണ്ടാക്കുക'],
  name: ['Your name', 'اسمك', 'നിങ്ങളുടെ പേര്'],
  email: ['Email', 'البريد الإلكتروني', 'ഇമെയിൽ'],
  password: ['Password', 'كلمة المرور', 'പാസ്‌വേഡ്'],
  rememberMe: ['Remember me', 'تذكرني', 'എന്നെ ഓർക്കുക'],
  forgot: ['Forgot password?', 'نسيت كلمة المرور؟', 'പാസ്‌വേഡ് മറന്നോ?'],
  sendReset: ['Send reset link', 'أرسل رابط الاستعادة', 'റീസെറ്റ് ലിങ്ക് അയക്കുക'],
  resetSent: ['Check your inbox for a link to set a new password.', 'تحقق من بريدك لتعيين كلمة مرور جديدة.', 'പുതിയ പാസ്‌വേഡിനുള്ള ലിങ്ക് ഇമെയിലിൽ നോക്കുക.'],
  backToSignIn: ['Back to sign in', 'العودة لتسجيل الدخول', 'സൈൻ ഇന്നിലേക്ക് മടങ്ങുക'],
  orWith: ['or continue with', 'أو تابع باستخدام', 'അല്ലെങ്കിൽ ഇതുവഴി'],
  noAccount: ['New here? Create an account', 'جديد؟ أنشئ حساباً', 'പുതിയതാണോ? അക്കൗണ്ട് ഉണ്ടാക്കൂ'],
  haveAccount: ['Already have an account? Sign in', 'لديك حساب؟ سجّل الدخول', 'അക്കൗണ്ട് ഉണ്ടോ? സൈൻ ഇൻ ചെയ്യൂ'],
  demoNote: ['Demo mode: your data stays on this device until cloud sync is switched on.', 'الوضع التجريبي: بياناتك على هذا الجهاز فقط.', 'ഡെമോ മോഡ്: ഡാറ്റ ഈ ഉപകരണത്തിൽ മാത്രം.'],
  // tabs
  today: ['Today', 'اليوم', 'ഇന്ന്'],
  track: ['Progress', 'التقدّم', 'പുരോഗതി'],
  qibla: ['Qibla', 'القبلة', 'ഖിബ്‌ല'],
  duas: ['Duas', 'الأدعية', 'ദുആകൾ'],
  family: ['Family', 'العائلة', 'കുടുംബം'],
  more: ['More', 'المزيد', 'കൂടുതൽ'],
  // prayers
  fajr: ['Fajr', 'الفجر', 'സുബ്ഹ്'],
  sunrise: ['Sunrise', 'الشروق', 'സൂര്യോദയം'],
  dhuhr: ['Dhuhr', 'الظهر', 'ളുഹ്ർ'],
  asr: ['Asr', 'العصر', 'അസ്ർ'],
  maghrib: ['Maghrib', 'المغرب', 'മഗ്‌രിബ്'],
  isha: ['Isha', 'العشاء', 'ഇശാ'],
  nextPrayer: ['Next prayer', 'الصلاة القادمة', 'അടുത്ത നിസ്കാരം'],
  in: ['in', 'بعد', 'ഇനി'],
  assalam: ['Assalamu alaikum', 'السلام عليكم', 'അസ്സലാമു അലൈക്കും'],
  tapToLog: ['Tap a prayer once you have prayed', 'اضغط على الصلاة بعد أدائها', 'നിസ്കരിച്ചാൽ ടാപ്പ് ചെയ്യുക'],
  jamaah: ['In jamaah', 'جماعة', 'ജമാഅത്തായി'],
  prayed: ['Prayed', 'صلّيت', 'നിസ്കരിച്ചു'],
  late: ['Prayed late', 'متأخر', 'വൈകി നിസ്കരിച്ചു'],
  missed: ['Missed', 'فاتتني', 'നഷ്ടമായി'],
  clear: ['Clear', 'مسح', 'മായ്ക്കുക'],
  allDone: ['MashaAllah! All five prayers today 🌙', 'ما شاء الله! الصلوات الخمس اليوم 🌙', 'മാഷാ അല്ലാഹ്! ഇന്ന് അഞ്ചും നിസ്കരിച്ചു 🌙'],
  ofFive: ['of 5 today', 'من ٥ اليوم', '/ 5 ഇന്ന്'],
  streak: ['day streak', 'أيام متتالية', 'ദിവസം തുടർച്ച'],
  fasting: ['Fasting today', 'صائم اليوم', 'ഇന്ന് നോമ്പുണ്ട്'],
  ayahOfDay: ['Ayah of the day', 'آية اليوم', 'ഇന്നത്തെ ആയത്ത്'],
  setLocation: ['Set your location', 'حدّد موقعك', 'സ്ഥലം സജ്ജമാക്കുക'],
  useGps: ['Use my location', 'استخدم موقعي', 'എന്റെ ലൊക്കേഷൻ'],
  searchCity: ['Search a city', 'ابحث عن مدينة', 'നഗരം തിരയുക'],
  // progress
  last30: ['Last 30 days', 'آخر ٣٠ يوماً', 'കഴിഞ്ഞ 30 ദിവസം'],
  qada: ['Qada (missed prayers to make up)', 'القضاء', 'ഖളാ (വീട്ടാനുള്ള നിസ്കാരം)'],
  qadaHint: ['Keep a private count and reduce it as you make them up.', 'عداد خاص تنقصه كلما قضيت صلاة.', 'സ്വകാര്യ എണ്ണം. വീട്ടുമ്പോൾ കുറയ്ക്കുക.'],
  tasbih: ['Tasbih', 'التسبيح', 'തസ്ബീഹ്'],
  tapCount: ['Tap anywhere to count', 'اضغط للعدّ', 'എണ്ണാൻ ടാപ്പ് ചെയ്യുക'],
  reset: ['Reset', 'إعادة', 'റീസെറ്റ്'],
  // qibla
  qiblaHint: ['Hold your phone flat. Turn until the Kaaba lines up with the arrow.', 'أمسك الهاتف أفقياً وأدِر حتى تتطابق الكعبة مع السهم.', 'ഫോൺ നിരപ്പായി പിടിക്കുക. കഅ്ബ അമ്പടയാളവുമായി ചേരുംവരെ തിരിയുക.'],
  qiblaAligned: ['You are facing the Qibla', 'أنت تواجه القبلة', 'നിങ്ങൾ ഖിബ്‌ലക്ക് അഭിമുഖമാണ്'],
  fromNorth: ['from North', 'من الشمال', 'വടക്ക് നിന്ന്'],
  toMakkah: ['to Makkah', 'إلى مكة', 'മക്കയിലേക്ക്'],
  enableCompass: ['Start compass', 'تشغيل البوصلة', 'കോമ്പസ് തുടങ്ങുക'],
  noCompass: ['No compass on this device. Use the angle from North with a physical compass.', 'لا توجد بوصلة على هذا الجهاز.', 'ഈ ഉപകരണത്തിൽ കോമ്പസ് ഇല്ല.'],
  // duas & guide
  guide: ['How to pray', 'كيفية الصلاة', 'നിസ്കരിക്കേണ്ട വിധം'],
  wudu: ['Wudu', 'الوضوء', 'വുളൂ'],
  search: ['Search', 'بحث', 'തിരയുക'],
  // family
  familyIntro: ['Pray together, grow together. See each other’s salah, send kind reminders, and set screen timers for children.', 'صلّوا معاً. شاهدوا صلاة بعضكم وأرسلوا تذكيراً لطيفاً.', 'ഒരുമിച്ച് നിസ്കരിക്കാം. പരസ്പരം കാണാം, സ്നേഹത്തോടെ ഓർമ്മിപ്പിക്കാം.'],
  createFamily: ['Create a family', 'إنشاء عائلة', 'കുടുംബം ഉണ്ടാക്കുക'],
  joinFamily: ['Join with a code', 'انضم برمز', 'കോഡ് വഴി ചേരുക'],
  familyName: ['Family name', 'اسم العائلة', 'കുടുംബപ്പേര്'],
  inviteCode: ['Invite code', 'رمز الدعوة', 'ക്ഷണ കോഡ്'],
  shareCode: ['Share this code with your spouse and children', 'شارك هذا الرمز مع زوجك وأطفالك', 'ഈ കോഡ് ജീവിതപങ്കാളിക്കും മക്കൾക്കും നൽകുക'],
  iAm: ['I am a', 'أنا', 'ഞാൻ'],
  roleAdult: ['Spouse / adult', 'زوج / بالغ', 'ജീവിതപങ്കാളി / മുതിർന്നവർ'],
  roleParent: ['Parent', 'والد', 'രക്ഷിതാവ്'],
  roleChild: ['Child', 'طفل', 'കുട്ടി'],
  nudge: ['Send a kind reminder', 'أرسل تذكيراً لطيفاً', 'സ്നേഹപൂർവ്വം ഓർമ്മിപ്പിക്കുക'],
  nudgeSent: ['Reminder sent', 'تم الإرسال', 'അയച്ചു'],
  nudges: ['Reminders', 'التذكيرات', 'ഓർമ്മപ്പെടുത്തലുകൾ'],
  leave: ['Leave family', 'مغادرة العائلة', 'കുടുംബം വിടുക'],
  screenTime: ['Screen time', 'وقت الشاشة', 'സ്ക്രീൻ സമയം'],
  lockFor: ['Lock phone for', 'اقفل الهاتف لمدة', 'ഫോൺ ലോക്ക് ചെയ്യുക'],
  minutes: ['min', 'د', 'മിനി'],
  unlock: ['Unlock now', 'افتح الآن', 'ഇപ്പോൾ തുറക്കുക'],
  lockedUntil: ['Locked until', 'مقفل حتى', 'ലോക്ക് ചെയ്തിരിക്കുന്നു'],
  lockReasonSalah: ['Time for salah', 'حان وقت الصلاة', 'നിസ്കാര സമയം'],
  lockReasonBreak: ['Screen break', 'استراحة من الشاشة', 'സ്ക്രീൻ ഇടവേള'],
  lockReasonSleep: ['Bedtime', 'وقت النوم', 'ഉറക്ക സമയം'],
  // more
  settings: ['Settings', 'الإعدادات', 'ക്രമീകരണങ്ങൾ'],
  language: ['Language', 'اللغة', 'ഭാഷ'],
  method: ['Calculation method', 'طريقة الحساب', 'കണക്കുകൂട്ടൽ രീതി'],
  madhab: ['Asr method', 'حساب العصر', 'അസ്ർ രീതി'],
  auto: ['Automatic', 'تلقائي', 'സ്വയമേവ'],
  reminder: ['Remind me before', 'ذكّرني قبل', 'മുമ്പ് ഓർമ്മിപ്പിക്കുക'],
  location: ['Location', 'الموقع', 'സ്ഥലം'],
  donate: ['Support Niskaram', 'ادعم نسكارم', 'നിസ്കാരത്തെ പിന്തുണയ്ക്കുക'],
  donateBody: ['Niskaram is completely free for everyone, forever. If it helps your family, you can support it as sadaqah. Every gift keeps it free for someone else.', 'التطبيق مجاني تماماً للجميع. إن نفعك يمكنك دعمه صدقةً.', 'നിസ്കാരം എല്ലാവർക്കും പൂർണ്ണമായും സൗജന്യമാണ്. ഉപകാരപ്പെട്ടാൽ സ്വദഖയായി പിന്തുണയ്ക്കാം.'],
  donateSoon: ['The donation link is coming soon, in sha Allah.', 'رابط التبرع قريباً إن شاء الله.', 'സംഭാവന ലിങ്ക് ഉടൻ, ഇൻ ഷാ അല്ലാഹ്.'],
  signOut: ['Sign out', 'تسجيل الخروج', 'സൈൻ ഔട്ട്'],
  admin: ['Admin dashboard', 'لوحة الإدارة', 'അഡ്മിൻ ഡാഷ്ബോർഡ്'],
  profile: ['Profile', 'الملف الشخصي', 'പ്രൊഫൈൽ'],
  save: ['Save', 'حفظ', 'സേവ്'],
  theme: ['Appearance', 'المظهر', 'രൂപം'],
  light: ['Light', 'فاتح', 'ലൈറ്റ്'],
  dark: ['Dark', 'داكن', 'ഡാർക്ക്'],
  system: ['System', 'النظام', 'സിസ്റ്റം'],
  about: ['Made with love for the ummah. Free forever.', 'صُنع بحب للأمة. مجاني دائماً.', 'ഉമ്മത്തിനായി സ്നേഹത്തോടെ. എന്നും സൗജന്യം.'],
} satisfies Record<string, [string, string, string]>

export type TKey = keyof typeof T
const IDX: Record<Lang, number> = { en: 0, ar: 1, ml: 2 }

export function translate(lang: Lang, key: TKey) {
  return T[key][IDX[lang]] || T[key][0]
}

export const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => {} })

export function useT() {
  const { lang } = useContext(LangContext)
  return (key: TKey) => translate(lang, key)
}
export const useLang = () => useContext(LangContext)
