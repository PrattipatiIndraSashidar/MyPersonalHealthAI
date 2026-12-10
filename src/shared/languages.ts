export type LanguageCode =
  | 'en-IN'
  | 'te-IN'
  | 'hi-IN'
  | 'ta-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'mr-IN'
  | 'bn-IN'
  | 'gu-IN'
  | 'pa-IN'
  | 'or-IN'
  | 'ur-IN';

export interface LanguageMetadata {
  code: LanguageCode;
  name: string;
  nativeName: string;
  scriptName: string;
  rtl: boolean;
  ttsSupported: boolean;
  sttNote: string;
}

export const SUPPORTED_LANGUAGES: LanguageMetadata[] = [
  {
    code: 'en-IN',
    name: 'English',
    nativeName: 'English',
    scriptName: 'Latin',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Full voice dictation & audio playback via Gemini Speech and Web Speech API.',
  },
  {
    code: 'te-IN',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    scriptName: 'Telugu',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & spoken Telugu synthesis enabled; browser native STT varies by OS.',
  },
  {
    code: 'hi-IN',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    scriptName: 'Devanagari',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & spoken Hindi synthesis enabled; browser native STT varies by OS.',
  },
  {
    code: 'ta-IN',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    scriptName: 'Tamil',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & Tamil voice playback enabled; browser Web Speech support may vary.',
  },
  {
    code: 'kn-IN',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    scriptName: 'Kannada',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & Kannada voice playback enabled.',
  },
  {
    code: 'ml-IN',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    scriptName: 'Malayalam',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & Malayalam voice playback enabled.',
  },
  {
    code: 'mr-IN',
    name: 'Marathi',
    nativeName: 'मराठी',
    scriptName: 'Devanagari',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & Marathi voice playback enabled.',
  },
  {
    code: 'bn-IN',
    name: 'Bengali',
    nativeName: 'বাংলা',
    scriptName: 'Bengali',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & Bengali voice playback enabled.',
  },
  {
    code: 'gu-IN',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    scriptName: 'Gujarati',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & Gujarati voice playback enabled.',
  },
  {
    code: 'pa-IN',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    scriptName: 'Gurmukhi',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription & Punjabi voice playback enabled.',
  },
  {
    code: 'or-IN',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    scriptName: 'Odia',
    rtl: false,
    ttsSupported: true,
    sttNote: 'Gemini audio transcription supported; spoken synthesis falls back cleanly if unavailable on device.',
  },
  {
    code: 'ur-IN',
    name: 'Urdu',
    nativeName: 'اردو',
    scriptName: 'Perso-Arabic (RTL)',
    rtl: true,
    ttsSupported: true,
    sttNote: 'Right-to-left (RTL) script rendering and Gemini audio transcription enabled.',
  },
];

export const SUPPORTED_LANGUAGE_CODES: [LanguageCode, ...LanguageCode[]] = [
  'en-IN',
  'te-IN',
  'hi-IN',
  'ta-IN',
  'kn-IN',
  'ml-IN',
  'mr-IN',
  'bn-IN',
  'gu-IN',
  'pa-IN',
  'or-IN',
  'ur-IN',
];

export function isSupportedLanguage(code: unknown): code is LanguageCode {
  return typeof code === 'string' && SUPPORTED_LANGUAGE_CODES.includes(code as LanguageCode);
}

export function normalizeLanguageCode(code: unknown): LanguageCode {
  return isSupportedLanguage(code) ? code : 'en-IN';
}

export function getLanguageMeta(code: unknown): LanguageMetadata {
  const normalized = normalizeLanguageCode(code);
  return SUPPORTED_LANGUAGES.find((l) => l.code === normalized) ?? SUPPORTED_LANGUAGES[0];
}

/**
 * Reviewed static emergency triage templates per language.
 * Never rely solely on unreviewed on-the-fly LLM translation for urgent medical escalation warnings.
 */
export const REVIEWED_EMERGENCY_GUIDANCE: Record<
  LanguageCode,
  {
    headline: string;
    body: string;
    followUps: string[];
  }
> = {
  'en-IN': {
    headline: 'Urgent Medical Safety Notice',
    body:
      'Your message mentions a potentially serious symptom. Please prioritize immediate medical evaluation over any fitness or nutrition routine.\n\n' +
      '• Contact emergency services immediately (India: 112 / 108, US: 911, UK/EU: 999 / 112) or visit the nearest emergency department.\n' +
      '• Do not exercise or take unprescribed remedies while experiencing acute symptoms.\n' +
      '• HealthMate AI provides wellness education only and cannot diagnose or treat medical emergencies.',
    followUps: [
      'What questions should I prepare for an urgent doctor visit?',
      'Pause workout routine until cleared by a doctor',
    ],
  },
  'te-IN': {
    headline: 'తక్షణ వైద్య భద్రతా సూచన',
    body:
      'మీ సందేశంలో తీవ్రమైన వైద్య లక్షణం ఉండవచ్చు. దయచేసి వ్యాయామం లేదా ఆహార ప్రణాళిక కంటే తక్షణ వైద్య పరీక్షకు ప్రాధాన్యత ఇవ్వండి.\n\n' +
      '• ఇది ఇప్పుడే జరుగుతుంటే లేదా తీవ్రమవుతుంటే వెంటనే అత్యవసర సేవలకు కాల్ చేయండి (భారతదేశంలో 112 లేదా 108) లేదా సమీప అత్యవసర ఆసుపత్రికి వెళ్ళండి.\n' +
      '• తీవ్ర లక్షణాలు ఉన్నప్పుడు వ్యాయామం చేయవద్దు మరియు డాక్టర్ సలహా లేకుండా మందులు వాడవద్దు.\n' +
      '• HealthMate AI సాధారణ ఆరోగ్య సమాచారం మాత్రమే అందిస్తుంది; ఇది అత్యవసర చికిత్స లేదా రోగనిర్ధారణ చేయదు.',
    followUps: [
      'డాక్టర్‌ను అడగవలసిన ముఖ్య ప్రశ్నలు ఏమిటి?',
      'వైద్యుల అనుమతి వచ్చే వరకు విశ్రాంతి తీసుకోండి',
    ],
  },
  'hi-IN': {
    headline: 'आपातकालीन चिकित्सा सुरक्षा सूचना',
    body:
      'आपके संदेश में गंभीर स्वास्थ्य लक्षण का उल्लेख है। कृपया किसी भी व्यायाम या आहार योजना से पहले तुरंत चिकित्सा जांच को प्राथमिकता दें।\n\n' +
      '• यदि लक्षण अभी हो रहे हैं या बढ़ रहे हैं, तो तुरंत आपातकालीन सेवा (भारत में 112 या 108, अन्य देशों में 911/999) पर कॉल करें या नजदीकी आपातकालीन अस्पताल जाएं।\n' +
      '• तीव्र लक्षणों के दौरान व्यायाम न करें और बिना डॉक्टर की सलाह के कोई दवा न लें।\n' +
      '• HealthMate AI केवल सामान्य स्वास्थ्य जानकारी देता है और चिकित्सा आपातकाल का निदान या उपचार नहीं कर सकता।',
    followUps: [
      'डॉक्टर से पूछने के लिए ज़रूरी सवाल क्या हैं?',
      'डॉक्टर की सलाह मिलने तक आराम करें',
    ],
  },
  'ta-IN': {
    headline: 'அவசர மருத்துவ பாதுகாப்பு அறிவிப்பு',
    body:
      'உங்கள் செய்தியில் தீவிரமான உடல்நல அறிகுறி குறிப்பிடப்பட்டுள்ளது. உடற்பயிற்சி அல்லது உணவுத் திட்டத்தை விட உடனடி மருத்துவ பரிசோதனைக்கு முன்னுரிமை அளிக்கவும்.\n\n' +
      '• அறிகுறி தீவிரமாக இருந்தால் உடனே அவசர உதவி எண்ணை அழைக்கவும் (இந்தியாவில் 112 அல்லது 108) அல்லது அருகிலுள்ள அவசர சிகிச்சை பிரிவுக்கு செல்லவும்.\n' +
      '• தீவிர அறிகுறிகள் இருக்கும்போது உடற்பயிற்சி செய்ய வேண்டாம்.\n' +
      '• HealthMate AI பொது நல வழிகாட்டல் மட்டுமே; இது மருத்துவ நோயறிதல் அல்லது அவசர சிகிச்சை அல்ல.',
    followUps: [
      'மருத்துவரிடம் கேட்க வேண்டிய முக்கிய கேள்விகள் என்ன?',
      'மருத்துவர் அனுமதிக்கும் வரை ஓய்வெடுக்கவும்',
    ],
  },
  'kn-IN': {
    headline: 'ತುರ್ತು ವೈದ್ಯಕೀಯ ಸುರಕ್ಷತಾ ಸೂಚನೆ',
    body:
      'ನಿಮ್ಮ ಸಂದೇಶದಲ್ಲಿ ಗಂಭೀರ ಆರೋಗ್ಯ ಲಕ್ಷಣದ ಉಲ್ಲೇಖವಿದೆ. ದಯವಿಟ್ಟು ವ್ಯಾಯಾಮ ಅಥವಾ ಆಹಾರ ಯೋಜನೆಗಿಂತ ತಕ್ಷಣದ ವೈದ್ಯಕೀಯ ತಪಾಸಣೆಗೆ ಆದ್ಯತೆ ನೀಡಿ.\n\n' +
      '• ತಕ್ಷಣ ತುರ್ತು ಸೇವೆಗಳಿಗೆ ಕರೆ ಮಾಡಿ (ಭಾರತದಲ್ಲಿ 112 ಅಥವಾ 108) ಅಥವಾ ಹತ್ತಿರದ ತುರ್ತು ಚಿಕಿತ್ಸಾ ಕೇಂದ್ರಕ್ಕೆ ಭೇಟಿ ನೀಡಿ.\n' +
      '• ತೀವ್ರ ಲಕ್ಷಣಗಳಿದ್ದಾಗ ವ್ಯಾಯಾಮ ಮಾಡಬೇಡಿ ಮತ್ತು ವೈದ್ಯರ ಸಲಹೆಯಿಲ್ಲದೆ ಔಷಧಿ ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ.\n' +
      '• HealthMate AI ಕೇವಲ ಸಾಮಾನ್ಯ ಆರೋಗ್ಯ ಮಾಹಿತಿ ನೀಡುತ್ತದೆ, ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯ ಮಾಡುವುದಿಲ್ಲ.',
    followUps: [
      'ವೈದ್ಯರನ್ನು ಕೇಳಬೇಕಾದ ಪ್ರಮುಖ ಪ್ರಶ್ನೆಗಳು ಯಾವುವು?',
      'ವೈದ್ಯರ ಸಲಹೆಯವರೆಗೆ ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ',
    ],
  },
  'ml-IN': {
    headline: 'അടിയന്തര വൈദ്യ സുരക്ഷാ അറിയിപ്പ്',
    body:
      'നിങ്ങളുടെ സന്ദേശത്തിൽ ഗുരുതരമായ ആരോഗ്യ ലക്ഷണം പരാമർശിച്ചിട്ടുണ്ട്. ദയവായി വ്യായാമത്തേക്കാൾ ഉടനടി വൈദ്യപരിശോധനയ്ക്ക് മുൻഗണന നൽകുക.\n\n' +
      '• അടിയന്തര സഹായത്തിനായി ഉടൻ വിളിക്കുക (ഇന്ത്യയിൽ 112 അല്ലെങ്കിൽ 108) അല്ലെങ്കിൽ അടുത്തുള്ള എമർജൻസി ആശുപത്രിയിൽ പോകുക.\n' +
      '• കടുത്ത ലക്ഷണങ്ങൾ ഉള്ളപ്പോൾ വ്യായാമം ചെയ്യരുത്.\n' +
      '• HealthMate AI പൊതു ആരോഗ്യ വിവരങ്ങൾ മാത്രമാണ് നൽകുന്നത്; രോഗനിർണയമോ അടിയന്തര ചികിത്സയോ നൽകുന്നില്ല.',
    followUps: [
      'ഡോക്ടറോട് ചോദിക്കേണ്ട പ്രധാന ചോദ്യങ്ങൾ എന്തൊക്കെയാണ്?',
      'ഡോക്ടർ നിർദ്ദേശിക്കുന്നത് വരെ വിശ്രമിക്കുക',
    ],
  },
  'mr-IN': {
    headline: 'तातडीची वैद्यकीय सुरक्षा सूचना',
    body:
      'तुमच्या संदेशात गंभीर आरोग्य लक्षणांचा उल्लेख आहे. कृपया व्यायाम किंवा आहार योजनेपेक्षा तातडीच्या वैद्यकीय तपासणीला प्राधान्य द्या.\n\n' +
      '• लक्षणे वाढत असल्यास त्वरित आपत्कालीन सेवेशी संपर्क साधा (भारतामध्ये 112 किंवा 108) किंवा जवळच्या इमर्जन्सी रुग्णालयात जा.\n' +
      '• तीव्र लक्षणे असताना व्यायाम करू नका आणि डॉक्टरांच्या सल्ल्याशिवाय औषधे घेऊ नका.\n' +
      '• HealthMate AI केवळ सामान्य आरोग्य माहिती देते; ते वैद्यकीय निदान किंवा उपचार करू शकत नाही.',
    followUps: [
      'डॉक्टरांना विचारण्यासाठी महत्त्वाचे प्रश्न कोणते?',
      'डॉक्टरांच्या परवानगीपर्यंत विश्रांती घ्या',
    ],
  },
  'bn-IN': {
    headline: 'জরুরি চিকিৎসা নিরাপত্তা বার্তা',
    body:
      'আপনার বার্তায় গুরুতর স্বাস্থ্য লক্ষণের উল্লেখ রয়েছে। অনুগ্রহ করে ব্যায়াম বা ডায়েটের চেয়ে অবিলম্বে চিকিৎসকের পরামর্শকে অগ্রাধিকার দিন।\n\n' +
      '• উপসর্গ তীব্র হলে অবিলম্বে জরুরি পরিষেবায় কল করুন (ভারতে 112 বা 108) অথবা নিকটতম জরুরি বিভাগে যান।\n' +
      '• তীব্র উপসর্গের সময় ব্যায়াম করবেন না বা চিকিৎসকের পরামর্শ ছাড়া ওষুধ খাবেন না।\n' +
      '• HealthMate AI শুধুমাত্র সাধারণ স্বাস্থ্য তথ্য দেয়; এটি চিকিৎসা নির্ণয় বা জরুরি চিকিৎসা করে না।',
    followUps: [
      'ডাক্তারকে জিজ্ঞাসা করার জন্য জরুরি প্রশ্ন কী কী?',
      'ডাক্তারের পরামর্শ না পাওয়া পর্যন্ত বিশ্রাম নিন',
    ],
  },
  'gu-IN': {
    headline: 'તાત્કાલિક તબીબી સુરક્ષા સૂચના',
    body:
      'તમારા સંદેશમાં ગંભીર લક્ષણનો ઉલ્લેખ છે. કૃપા કરીને કસરત કે આહાર યોજના પહેલાં તાત્કાલિક તબીબી તપાસને પ્રાથમિકતા આપો.\n\n' +
      '• જો લક્ષણો વધી રહ્યા હોય તો તરત જ ઇમરજન્સી સેવા પર કૉલ કરો (ભારતમાં 112 અથવા 108) અથવા નજીકની હોસ્પિટલના ઇમરજન્સી વિભાગમાં જાઓ.\n' +
      '• તીવ્ર લક્ષણો દરમિયાન કસરત કરશો નહીં અને ડૉક્ટરની સલાહ વિના દવા લેશો નહીં.\n' +
      '• HealthMate AI માત્ર સામાન્ય આરોગ્ય માહિતી આપે છે; તે તબીબી નિદાન કરતું નથી.',
    followUps: [
      'ડૉક્ટરને પૂછવા માટે મહત્વપૂર્ણ પ્રશ્નો કયા છે?',
      'ડૉક્ટરની મંજૂરી સુધી આરામ કરો',
    ],
  },
  'pa-IN': {
    headline: 'ਤੁਰੰਤ ਮੈਡੀਕਲ ਸੁਰੱਖਿਆ ਸੂਚਨਾ',
    body:
      'ਤੁਹਾਡੇ ਸੁਨੇਹੇ ਵਿੱਚ ਗੰਭੀਰ ਸਿਹਤ ਲੱਛਣ ਦਾ ਜ਼ਿਕਰ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਕਸਰਤ ਜਾਂ ਖੁਰਾਕ ਯੋਜਨਾ ਨਾਲੋਂ ਤੁਰੰਤ ਡਾਕਟਰੀ ਜਾਂਚ ਨੂੰ ਤਰਜੀਹ ਦਿਓ।\n\n' +
      '• ਤੁਰੰਤ ਐਮਰਜੈਂਸੀ ਸੇਵਾਵਾਂ ਨੂੰ ਕਾਲ ਕਰੋ (ਭਾਰਤ ਵਿੱਚ 112 ਜਾਂ 108) ਜਾਂ ਨਜ਼ਦੀਕੀ ਐਮਰਜੈਂਸੀ ਹਸਪਤਾਲ ਜਾਓ।\n' +
      '• ਤੇਜ਼ ਲੱਛਣਾਂ ਦੌਰਾਨ ਕਸਰਤ ਨਾ ਕਰੋ ਅਤੇ ਡਾਕਟਰ ਦੀ ਸਲਾਹ ਤੋਂ ਬਿਨਾਂ ਦਵਾਈ ਨਾ ਲਓ।\n' +
      '• HealthMate AI ਸਿਰਫ਼ ਆਮ ਸਿਹਤ ਜਾਣਕਾਰੀ ਦਿੰਦਾ ਹੈ ਅਤੇ ਡਾਕਟਰੀ ਇਲਾਜ ਨਹੀਂ ਕਰ ਸਕਦਾ।',
    followUps: [
      'ਡਾਕਟਰ ਨੂੰ ਪੁੱਛਣ ਲਈ ਜ਼ਰੂਰੀ ਸਵਾਲ ਕਿਹੜੇ ਹਨ?',
      'ਡਾਕਟਰ ਦੀ ਸਲਾਹ ਤੱਕ ਆਰਾਮ ਕਰੋ',
    ],
  },
  'or-IN': {
    headline: 'ଜରୁରୀ ଚିକିତ୍ସା ସୁରକ୍ଷା ସୂଚନା',
    body:
      'ଆପଣଙ୍କ ବାର୍ତ୍ତାରେ ଗମ୍ଭୀର ସ୍ୱାସ୍ଥ୍ୟ ଲକ୍ଷଣ ଉଲ୍ଲେଖ ଅଛି। ଦୟାକରି ବ୍ୟାୟାମ କିମ୍ବା ଖାଦ୍ୟ ଯୋଜନା ଅପେକ୍ଷା ତୁରନ୍ତ ଡାକ୍ତରୀ ପରୀକ୍ଷାକୁ ପ୍ରାଥମିକତା ଦିଅନ୍ତୁ।\n\n' +
      '• ଲକ୍ଷଣ ବଢ଼ୁଥିଲେ ତୁରନ୍ତ ଜରୁରୀକାଳୀନ ସେବାକୁ କଲ୍ କରନ୍ତୁ (ଭାରତରେ 112 କିମ୍ବା 108) କିମ୍ବା ନିକଟତମ ଜରୁରୀକାଳୀନ ହସ୍ପିଟାଲକୁ ଯାଆନ୍ତୁ।\n' +
      '• ତୀବ୍ର ଲକ୍ଷଣ ସମୟରେ ବ୍ୟାୟାମ କରନ୍ତୁ ନାହିଁ।\n' +
      '• HealthMate AI କେବଳ ସାଧାରଣ ସ୍ୱାସ୍ଥ୍ୟ ସୂଚନା ଦିଏ; ଏହା ରୋଗ ନିର୍ଣ୍ଣୟ କରେ ନାହିଁ।',
    followUps: [
      'ଡାକ୍ତରଙ୍କୁ ପଚାରିବା ପାଇଁ ମୁଖ୍ୟ ପ୍ରଶ୍ନ କ’ଣ?',
      'ଡାକ୍ତରଙ୍କ ପରାମର୍ଶ ପର୍ଯ୍ୟନ୍ତ ବିଶ୍ରାମ ନିଅନ୍ତୁ',
    ],
  },
  'ur-IN': {
    headline: 'فوری طبی حفاظتی اطلاع',
    body:
      'آپ کے پیغام میں ایک ممکنہ طور پر سنگین علامت کا ذکر ہے۔ براہ کرم ورزش یا غذائی منصوبے سے پہلے فوری طبی معائنے کو ترجیح دیں۔\n\n' +
      '• اگر علامات ابھی موجود ہیں یا بڑھ رہی ہیں تو فوری طور پر ایمرجنسی سروسز کو کال کریں (بھارت میں 112 یا 108) یا قریبی ایمرجنسی ہسپتال جائیں۔\n' +
      '• شدید علامات کے دوران ورزش نہ کریں اور ڈاکٹر کے مشورے کے بغیر کوئی دوا نہ لیں۔\n' +
      '• HealthMate AI صرف عمومی صحت کی معلومات فراہم کرتا ہے اور طبی تشخیص یا علاج نہیں کر سکتا۔',
    followUps: [
      'ڈاکٹر سے پوچھنے کے لیے اہم سوالات کیا ہیں؟',
      'ڈاکٹر کے مشورے تک آرام کریں',
    ],
  },
};

type UiDictionaryKey =
  | 'nav.dashboard'
  | 'nav.assistant'
  | 'nav.nutrition'
  | 'nav.protein'
  | 'nav.foodScanner'
  | 'nav.foods'
  | 'nav.macros'
  | 'nav.workouts'
  | 'nav.exercises'
  | 'nav.hydration'
  | 'nav.walking'
  | 'nav.reports'
  | 'nav.notifications'
  | 'nav.memory'
  | 'nav.profile'
  | 'nav.privacy'
  | 'action.askAi'
  | 'action.scanFood'
  | 'action.createRecipe'
  | 'action.startWorkout'
  | 'action.logWater'
  | 'action.translate'
  | 'label.dailyCompletion'
  | 'label.calories'
  | 'label.protein'
  | 'label.water'
  | 'label.steps'
  | 'label.sleep'
  | 'label.medicalDisclaimer';

const UI_TRANSLATIONS: Partial<Record<LanguageCode, Partial<Record<UiDictionaryKey, string>>>> = {
  'en-IN': {
    'nav.dashboard': 'Daily Dashboard',
    'nav.assistant': 'AI Health Assistant',
    'nav.nutrition': 'Meal Planner',
    'nav.protein': 'Protein & Recipes',
    'nav.foodScanner': 'AI Food Scanner',
    'nav.foods': 'Food Database',
    'nav.macros': 'Macro Calculator',
    'nav.workouts': 'Workout Planner',
    'nav.exercises': 'Exercise Library',
    'nav.hydration': 'Hydration',
    'nav.walking': 'Walking & Activity',
    'nav.reports': 'Progress Reports',
    'nav.notifications': 'Reminders & Coach',
    'nav.memory': 'Personal AI Memory',
    'nav.profile': 'Health Profile',
    'nav.privacy': 'Privacy & Security',
    'action.askAi': 'Ask HealthMate',
    'action.scanFood': 'Scan Food',
    'action.createRecipe': 'Create Recipe',
    'action.startWorkout': 'Start Workout',
    'action.logWater': 'Log Water',
    'action.translate': 'Translate',
    'label.dailyCompletion': 'Daily Readiness',
    'label.calories': 'Calories',
    'label.protein': 'Protein',
    'label.water': 'Hydration',
    'label.steps': 'Steps',
    'label.sleep': 'Sleep',
    'label.medicalDisclaimer':
      'Educational health & lifestyle companion only — does not diagnose diseases or prescribe treatments.',
  },
  'te-IN': {
    'nav.dashboard': 'రోజువారీ డ్యాష్‌బోర్డ్',
    'nav.assistant': 'AI ఆరోగ్య సహాయకుడు',
    'nav.nutrition': 'భోజన ప్రణాళిక',
    'nav.protein': 'ప్రోటీన్ & వంటకాలు',
    'nav.foodScanner': 'AI ఆహార స్కానర్',
    'nav.foods': 'ఆహార డేటాబేస్',
    'nav.macros': 'మాక్రో కాలిక్యులేటర్',
    'nav.workouts': 'వ్యాయామ ప్రణాళిక',
    'nav.exercises': 'వ్యాయామ లైబ్రరీ',
    'nav.hydration': 'నీటి పర్యవేక్షణ',
    'nav.walking': 'నడక & కదలిక',
    'nav.reports': 'పురోగతి నివేదికలు',
    'nav.notifications': 'రిమైండర్లు & కోచ్',
    'nav.memory': 'వ్యక్తిగత AI మెమరీ',
    'nav.profile': 'ఆరోగ్య ప్రొఫైల్',
    'nav.privacy': 'గోప్యత & భద్రత',
    'action.askAi': 'HealthMate ను అడగండి',
    'action.scanFood': 'ఆహారం స్కాన్',
    'action.createRecipe': 'రెసిపీ సృష్టించు',
    'action.startWorkout': 'వ్యాయామం ప్రారంభించు',
    'action.logWater': 'నీరు నమోదు',
    'action.translate': 'అనువదించు',
    'label.dailyCompletion': 'రోజువారీ పూర్తి',
    'label.calories': 'కేలరీలు',
    'label.protein': 'ప్రోటీన్',
    'label.water': 'నీరు',
    'label.steps': 'అడుగులు',
    'label.sleep': 'నిద్ర',
    'label.medicalDisclaimer':
      'ఇది సాధారణ ఆరోగ్య & జీవనశైలి సహాయకం మాత్రమే — వ్యాధులను నిర్ధారించదు లేదా మందులు సూచించదు.',
  },
  'hi-IN': {
    'nav.dashboard': 'दैनिक डैशबोर्ड',
    'nav.assistant': 'AI स्वास्थ्य सहायक',
    'nav.nutrition': 'भोजन योजना',
    'nav.protein': 'प्रोटीन और रेसिपी',
    'nav.foodScanner': 'AI फ़ूड स्कैनर',
    'nav.foods': 'खाद्य डेटाबेस',
    'nav.macros': 'मैक्रो कैलकुलेटर',
    'nav.workouts': 'वर्कआउट प्लानर',
    'nav.exercises': 'व्यायाम लाइब्रेरी',
    'nav.hydration': 'जल सेवन',
    'nav.walking': 'पैदल चलना',
    'nav.reports': 'प्रगति रिपोर्ट',
    'nav.notifications': 'रिमाइंडर और कोच',
    'nav.memory': 'व्यक्तिगत AI मेमोरी',
    'nav.profile': 'स्वास्थ्य प्रोफ़ाइल',
    'nav.privacy': 'गोपनीयता और सुरक्षा',
    'action.askAi': 'HealthMate से पूछें',
    'action.scanFood': 'फ़ूड स्कैन करें',
    'action.createRecipe': 'रेसिपी बनाएं',
    'action.startWorkout': 'वर्कआउट शुरू करें',
    'action.logWater': 'पानी दर्ज करें',
    'action.translate': 'अनुवाद करें',
    'label.dailyCompletion': 'दैनिक प्रगति',
    'label.calories': 'कैलोरी',
    'label.protein': 'प्रोटीन',
    'label.water': 'हाइड्रेशन',
    'label.steps': 'कदम',
    'label.sleep': 'नींद',
    'label.medicalDisclaimer':
      'केवल सामान्य स्वास्थ्य एवं जीवनशैली मार्गदर्शन — रोग निदान या दवा के लिए नहीं।',
  },
  'ta-IN': {
    'nav.dashboard': 'தினசரி முகப்பு',
    'nav.assistant': 'AI நல உதவியாளர்',
    'nav.nutrition': 'உணவுத் திட்டம்',
    'nav.protein': 'புரதம் & சமையல்',
    'nav.foodScanner': 'AI உணவு ஸ்கேனர்',
    'nav.foods': 'உணவுத் தரவுத்தளம்',
    'nav.macros': 'மேக்ரோ கணிப்பான்',
    'nav.workouts': 'உடற்பயிற்சி திட்டம்',
    'nav.exercises': 'பயிற்சி நூலகம்',
    'nav.hydration': 'நீர்ச்சத்து கண்காணிப்பு',
    'nav.walking': 'நடைபயிற்சி',
    'nav.reports': 'முன்னேற்ற அறிக்கை',
    'nav.notifications': 'நினைவூட்டல்கள்',
    'nav.memory': 'தனிப்பட்ட AI நினைவகம்',
    'nav.profile': 'நல விவரம்',
    'nav.privacy': 'தனியுரிமை & பாதுகாப்பு',
    'action.askAi': 'HealthMate-இடம் கேட்க',
    'action.scanFood': 'உணவு ஸ்கேன்',
    'action.createRecipe': 'செய்முறை உருவாக்கு',
    'action.startWorkout': 'பயிற்சி தொடங்கு',
    'action.logWater': 'நீர் பதிவு',
    'action.translate': 'மொழிபெயர்',
    'label.dailyCompletion': 'தினசரி நிறைவு',
    'label.calories': 'கலோரிகள்',
    'label.protein': 'புரதம்',
    'label.water': 'நீர்',
    'label.steps': 'அடிகள்',
    'label.sleep': 'தூக்கம்',
  },
  'kn-IN': {
    'nav.dashboard': 'ದೈನಂದಿನ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    'nav.assistant': 'AI ಆರೋಗ್ಯ ಸಹಾಯಕ',
    'nav.nutrition': 'ಆಹಾರ ಯೋಜನೆ',
    'nav.protein': 'ಪ್ರೋಟೀನ್ & ಪಾಕವಿಧಾನ',
    'nav.foodScanner': 'AI ಆಹಾರ ಸ್ಕ್ಯಾನರ್',
    'nav.workouts': 'ವ್ಯಾಯಾಮ ಯೋಜನೆ',
    'nav.hydration': 'ನೀರಿನ ಲೆಕ್ಕ',
    'nav.walking': 'ನಡಿಗೆ ಮತ್ತು ಚಟುವಟಿಕೆ',
    'nav.reports': 'ಪ್ರಗತಿ ವರದಿಗಳು',
    'nav.notifications': 'ಜ್ಞಾಪನೆಗಳು & ಕೋಚ್',
    'action.askAi': 'HealthMate ಕೇಳಿ',
    'action.translate': 'ಅನುವಾದಿಸಿ',
  },
  'ml-IN': {
    'nav.dashboard': 'ദൈനംദിന ഡാഷ്‌ബോർഡ്',
    'nav.assistant': 'AI ആരോഗ്യ സഹായി',
    'nav.nutrition': 'ഭക്ഷണ പദ്ധതി',
    'nav.protein': 'പ്രോട്ടീൻ & പാചകരീതി',
    'nav.foodScanner': 'AI ഫുഡ് സ്കാനർ',
    'nav.workouts': 'വ്യായാമ പദ്ധതി',
    'nav.hydration': 'ജലാംശം',
    'nav.walking': 'നടത്തം & ആക്റ്റിവിറ്റി',
    'nav.reports': 'പുരോഗതി റിപ്പോർട്ടുകൾ',
    'action.askAi': 'HealthMate-നോട് ചോദിക്കുക',
    'action.translate': 'വിവർത്തനം ചെയ്യുക',
  },
  'mr-IN': {
    'nav.dashboard': 'दैनिक डॅशबोर्ड',
    'nav.assistant': 'AI आरोग्य सहाय्यक',
    'nav.nutrition': 'आहार योजना',
    'nav.protein': 'प्रोटीन व पाककृती',
    'nav.foodScanner': 'AI फूड स्कॅनर',
    'nav.workouts': 'व्यायाम योजना',
    'nav.hydration': 'पाणी नोंदी',
    'nav.walking': 'चालणे व हालचाल',
    'nav.reports': 'प्रगती अहवाल',
    'action.askAi': 'HealthMate ला विचारा',
    'action.translate': 'भाषांतर करा',
  },
  'bn-IN': {
    'nav.dashboard': 'দৈনিক ড্যাশবোর্ড',
    'nav.assistant': 'AI স্বাস্থ্য সহায়ক',
    'nav.nutrition': 'খাবার পরিকল্পনা',
    'nav.protein': 'প্রোটিন ও রেসিপি',
    'nav.foodScanner': 'AI ফুড স্ক্যানার',
    'nav.workouts': 'ব্যায়াম পরিকল্পনা',
    'nav.hydration': 'পানি ট্র্যাকার',
    'nav.walking': 'হাঁটা ও অ্যাক্টিভিটি',
    'nav.reports': 'অগ্রগতি রিপোর্ট',
    'action.askAi': 'HealthMate-কে জিজ্ঞাসা করুন',
    'action.translate': 'অনুবাদ করুন',
  },
  'gu-IN': {
    'nav.dashboard': 'દૈનિક ડેશબોર્ડ',
    'nav.assistant': 'AI આરોગ્ય સહાયક',
    'nav.nutrition': 'ભોજન યોજના',
    'nav.protein': 'પ્રોટીન અને રેસીપી',
    'nav.foodScanner': 'AI ફૂડ સ્કેનર',
    'nav.workouts': 'કસરત યોજના',
    'nav.hydration': 'પાણી ટ્રેકર',
    'nav.walking': 'ચાલવું અને પ્રવૃત્તિ',
    'nav.reports': 'પ્રગતિ રિપોર્ટ',
    'action.askAi': 'HealthMate ને પૂછો',
    'action.translate': 'અનુવાદ કરો',
  },
  'pa-IN': {
    'nav.dashboard': 'ਰੋਜ਼ਾਨਾ ਡੈਸ਼ਬੋਰਡ',
    'nav.assistant': 'AI ਸਿਹਤ ਸਹਾਇਕ',
    'nav.nutrition': 'ਖੁਰਾਕ ਯੋਜਨਾ',
    'nav.protein': 'ਪ੍ਰੋਟੀਨ ਅਤੇ ਪਕਵਾਨ',
    'nav.foodScanner': 'AI ਫੂਡ ਸਕੈਨਰ',
    'nav.workouts': 'ਕਸਰਤ ਯੋਜਨਾ',
    'nav.hydration': 'ਪਾਣੀ ਟਰੈਕਰ',
    'nav.walking': 'ਸੈਰ ਅਤੇ ਗਤੀਵਿਧੀ',
    'nav.reports': 'ਪ੍ਰਗਤੀ ਰਿਪੋਰਟ',
    'action.askAi': 'HealthMate ਨੂੰ ਪੁੱਛੋ',
    'action.translate': 'ਅਨੁਵਾਦ ਕਰੋ',
  },
  'or-IN': {
    'nav.dashboard': 'ଦୈନିକ ଡ୍ୟାଶବୋର୍ଡ',
    'nav.assistant': 'AI ସ୍ୱାସ୍ଥ୍ୟ ସହାୟକ',
    'nav.nutrition': 'ଖାଦ୍ୟ ଯୋଜନା',
    'nav.protein': 'ପ୍ରୋଟିନ୍ ଓ ରେସିପି',
    'nav.foodScanner': 'AI ଖାଦ୍ୟ ସ୍କାନର୍',
    'nav.workouts': 'ବ୍ୟାୟାମ ଯୋଜନା',
    'nav.hydration': 'ଜଳ ଟ୍ରାକର୍',
    'nav.walking': 'ଚାଲିବା ଓ ଗତିବିଧି',
    'nav.reports': 'ପ୍ରଗତି ରିପୋର୍ଟ',
    'action.askAi': 'HealthMate କୁ ପଚାରନ୍ତୁ',
    'action.translate': 'ଅନୁବାଦ କରନ୍ତୁ',
  },
  'ur-IN': {
    'nav.dashboard': 'روزانہ ڈیش بورڈ',
    'nav.assistant': 'AI ہیلتھ اسسٹنٹ',
    'nav.nutrition': 'غذائی منصوبہ',
    'nav.protein': 'پروٹین اور تراکیب',
    'nav.foodScanner': 'AI فوڈ اسکینر',
    'nav.workouts': 'ورزش کا منصوبہ',
    'nav.hydration': 'پانی کا ریکارڈ',
    'nav.walking': 'چلنا اور سرگرمی',
    'nav.reports': 'پیش رفت کی رپورٹ',
    'action.askAi': 'HealthMate سے پوچھیں',
    'action.translate': 'ترجمہ کریں',
  },
};

export function translateUi(language: LanguageCode | string | undefined, key: UiDictionaryKey): string {
  const code = normalizeLanguageCode(language);
  return UI_TRANSLATIONS[code]?.[key] ?? UI_TRANSLATIONS['en-IN']?.[key] ?? key;
}
