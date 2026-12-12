export type SosLanguage = 'en' | 'hi' | 'or'

export type EmergencyCategory =
  | 'CHEST_PAIN'
  | 'BREATHING_DIFFICULTY'
  | 'STROKE_SIGNS'
  | 'SEVERE_BLEEDING'
  | 'UNCONSCIOUS_SEIZURE'
  | 'OTHER'

export interface QuickActionMeta {
  id: Exclude<EmergencyCategory, 'OTHER'>
  title: string
  promptText: string
  guidance: string
}

export interface SosTranslations {
  badgeTitle: string
  pageTitle: string
  pageSubtitle: string
  call112Title: string
  call112Subtitle: string
  call112Button: string
  desktopCallNote: string
  noReplaceWarning: string
  languageLabel: string
  quickActionsTitle: string
  quickActionsNote: string
  quickActions: QuickActionMeta[]
  reportTitle: string
  textPlaceholder: string
  voiceStart: string
  voiceStop: string
  voiceListening: string
  voiceUnsupported: string
  voiceNote: string
  generateSummary: string
  summaryTitle: string
  summaryUserReportedBadge: string
  summaryCopy: string
  summaryCopied: string
  summaryConfirm: string
  summaryConfirmed: string
  locationTitle: string
  shareLocationBtn: string
  stopSharingBtn: string
  copyLocationBtn: string
  locationConsentNote: string
  nearbyHospitalsTitle: string
  navigateBtn: string
}

export const SOS_TRANSLATIONS: Record<SosLanguage, SosTranslations> = {
  en: {
    badgeTitle: 'VaidyaX SOS — Emergency Coordination',
    pageTitle: 'Emergency Assistance & Hospital Discovery',
    pageSubtitle:
      'Communicate an emergency clearly, access India’s 112 helpline immediately, share your location only with consent, and view nearby hospitals.',
    call112Title: 'National Emergency Number: 112 (India)',
    call112Subtitle:
      'If someone may be in immediate danger, call 112 directly right away. Your device and mobile carrier handle the call.',
    call112Button: 'Call 112 Now',
    desktopCallNote: 'On desktop devices without calling, dial 112 from your phone immediately.',
    noReplaceWarning:
      'VaidyaX does not replace emergency services, does not diagnose, and does not dispatch ambulances.',
    languageLabel: 'Communication Language',
    quickActionsTitle: '1. Select Emergency Situation (Optional Quick Actions)',
    quickActionsNote:
      'These categories help communicate what you are observing. They are not medical diagnoses.',
    quickActions: [
      {
        id: 'CHEST_PAIN',
        title: 'Chest Pain / Suspected Cardiac',
        promptText: 'Experiencing chest pain or suspected cardiac emergency.',
        guidance:
          'Call 112 immediately. Help the person rest in a comfortable position and follow instructions from emergency responders.',
      },
      {
        id: 'BREATHING_DIFFICULTY',
        title: 'Breathing Difficulty',
        promptText: 'Experiencing severe difficulty breathing.',
        guidance:
          'Call 112 immediately. Keep the person upright if comfortable and await professional emergency guidance.',
      },
      {
        id: 'STROKE_SIGNS',
        title: 'Possible Stroke Signs',
        promptText: 'Observing possible stroke warning signs (face drooping, arm weakness, or speech difficulty).',
        guidance:
          'Call 112 immediately and note the time symptoms were first observed to share with responders.',
      },
      {
        id: 'SEVERE_BLEEDING',
        title: 'Severe Bleeding',
        promptText: 'Severe bleeding requiring urgent emergency attention.',
        guidance:
          'Call 112 immediately and follow instructions given by emergency dispatch personnel.',
      },
      {
        id: 'UNCONSCIOUS_SEIZURE',
        title: 'Unconsciousness / Seizure',
        promptText: 'Person is unconscious or experiencing a seizure.',
        guidance:
          'Call 112 immediately. Keep the surrounding area clear of hazards and follow responder instructions.',
      },
    ],
    reportTitle: '2. Describe the Situation (Text or Voice)',
    textPlaceholder: 'Describe what is happening and where help is needed...',
    voiceStart: 'Start Voice Input',
    voiceStop: 'Stop Recording',
    voiceListening: 'Listening... Speak clearly, then review the transcript below.',
    voiceUnsupported:
      'Browser voice recognition is not supported here. Please type your description below.',
    voiceNote:
      'Audio is processed by your browser only and is never uploaded or stored by VaidyaX. Speech accuracy varies by language.',
    generateSummary: 'Prepare Emergency Summary',
    summaryTitle: '3. Review & Confirm User-Reported Summary',
    summaryUserReportedBadge: 'User-Reported Information (Not a Clinical Diagnosis)',
    summaryCopy: 'Copy Summary',
    summaryCopied: 'Copied!',
    summaryConfirm: 'Confirm Summary',
    summaryConfirmed: 'Summary Confirmed for Sharing',
    locationTitle: '4. Explicit Location Sharing',
    shareLocationBtn: 'Share My Current Location',
    stopSharingBtn: 'Stop Sharing Location',
    copyLocationBtn: 'Copy Location',
    locationConsentNote:
      'Location permission is requested only when you click Share My Current Location. Coordinates stay in your browser and are never shared with external AI.',
    nearbyHospitalsTitle: '5. Nearby Hospitals (Synthetic Demonstration Data)',
    navigateBtn: 'Navigate',
  },
  hi: {
    badgeTitle: 'VaidyaX SOS — आपातकालीन समन्वय',
    pageTitle: 'आपातकालीन सहायता और अस्पताल खोज',
    pageSubtitle:
      'आपात स्थिति को स्पष्ट रूप से बताएं, तुरंत 112 पर कॉल करें, अपनी सहमति से स्थान साझा करें और नजदीकी अस्पताल देखें।',
    call112Title: 'राष्ट्रीय आपातकालीन नंबर: 112 (भारत)',
    call112Subtitle:
      'यदि कोई व्यक्ति तत्काल खतरे में है, तो तुरंत 112 पर कॉल करें। कॉल आपके फोन और नेटवर्क द्वारा किया जाता है।',
    call112Button: 'अभी 112 पर कॉल करें',
    desktopCallNote: 'यदि डेस्कटॉप पर कॉल सुविधा नहीं है, तो अपने मोबाइल फोन से तुरंत 112 डायल करें।',
    noReplaceWarning:
      'VaidyaX आपातकालीन सेवाओं का विकल्प नहीं है, न ही यह निदान करता है या एम्बुलेंस भेजता है।',
    languageLabel: 'संचार भाषा',
    quickActionsTitle: '1. आपातकालीन स्थिति चुनें (वैकल्पिक त्वरित विकल्प)',
    quickActionsNote: 'ये श्रेणियां स्थिति बताने के लिए हैं, चिकित्सा निदान नहीं हैं।',
    quickActions: [
      {
        id: 'CHEST_PAIN',
        title: 'सीने में दर्द / संभावित हृदय आपातकाल',
        promptText: 'सीने में दर्द या हृदय संबंधी संभावित आपात स्थिति हो रही है।',
        guidance: 'तुरंत 112 पर कॉल करें। व्यक्ति को आरामदायक स्थिति में बैठने दें और विशेषज्ञ निर्देशों का पालन करें।',
      },
      {
        id: 'BREATHING_DIFFICULTY',
        title: 'सांस लेने में कठिनाई',
        promptText: 'सांस लेने में गंभीर कठिनाई हो रही है।',
        guidance: 'तुरंत 112 पर कॉल करें और आपातकालीन विशेषज्ञ के निर्देशों की प्रतीक्षा करें।',
      },
      {
        id: 'STROKE_SIGNS',
        title: 'स्ट्रोक के संभावित संकेत',
        promptText: 'स्ट्रोक के संभावित लक्षण (चेहरा टेढ़ा होना, हाथ में कमजोरी या बोलने में कठिनाई) दिख रहे हैं।',
        guidance: 'तुरंत 112 पर कॉल करें और लक्षण शुरू होने का समय नोट करें।',
      },
      {
        id: 'SEVERE_BLEEDING',
        title: 'अत्यधिक रक्तस्राव',
        promptText: 'अत्यधिक रक्तस्राव हो रहा है और तत्काल सहायता की आवश्यकता है।',
        guidance: 'तुरंत 112 पर कॉल करें और आपातकालीन टीम के निर्देशों का पालन करें।',
      },
      {
        id: 'UNCONSCIOUS_SEIZURE',
        title: 'बेहोशी या दौरा पड़ना',
        promptText: 'व्यक्ति बेहोश है या उसे दौरा पड़ रहा है।',
        guidance: 'तुरंत 112 पर कॉल करें और आसपास का स्थान सुरक्षित रखें।',
      },
    ],
    reportTitle: '2. स्थिति का विवरण दें (टेक्स्ट या आवाज़)',
    textPlaceholder: 'बताएं कि क्या हो रहा है और मदद कहाँ चाहिए...',
    voiceStart: 'वॉयस इनपुट शुरू करें',
    voiceStop: 'रिकॉर्डिंग रोकें',
    voiceListening: 'सुन रहे हैं... बोलें और नीचे दिए गए टेक्स्ट की जांच करें।',
    voiceUnsupported: 'इस ब्राउज़र में वॉयस पहचान उपलब्ध नहीं है। कृपया नीचे टाइप करें।',
    voiceNote: 'ऑडियो केवल आपके ब्राउज़र में प्रोसेस होता है और सर्वर पर संग्रहीत नहीं किया जाता।',
    generateSummary: 'आपातकालीन सारांश तैयार करें',
    summaryTitle: '3. उपयोगकर्ता-रिपोर्ट सारांश की समीक्षा और पुष्टि करें',
    summaryUserReportedBadge: 'उपयोगकर्ता द्वारा दी गई जानकारी (चिकित्सा निदान नहीं)',
    summaryCopy: 'सारांश कॉपी करें',
    summaryCopied: 'कॉपी हो गया!',
    summaryConfirm: 'सारांश की पुष्टि करें',
    summaryConfirmed: 'साझा करने के लिए सारांश पुष्ट',
    locationTitle: '4. स्पष्ट स्थान साझाकरण',
    shareLocationBtn: 'मेरा वर्तमान स्थान साझा करें',
    stopSharingBtn: 'स्थान साझा करना बंद करें',
    copyLocationBtn: 'स्थान कॉपी करें',
    locationConsentNote:
      'स्थान अनुमति केवल आपके क्लिक करने पर मांगी जाती है। निर्देशांक बाहरी एआई को नहीं भेजे जाते।',
    nearbyHospitalsTitle: '5. नजदीकी अस्पताल (सिंथेटिक डेमो डेटा)',
    navigateBtn: 'नेविगेट करें',
  },
  or: {
    badgeTitle: 'VaidyaX SOS — ଜରୁରୀକାଳୀନ ସହାୟତା',
    pageTitle: 'ଜରୁରୀକାଳୀନ ସହାୟତା ଓ ହସ୍ପିଟାଲ୍ ଖୋଜ',
    pageSubtitle:
      'ଜରୁରୀକାଳୀନ ପରିସ୍ଥିତି ବିଷୟରେ ଜଣାନ୍ତୁ, ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ, ସମ୍ମତି ସହ ସ୍ଥାନ ସେୟାର କରନ୍ତୁ ଏବଂ ନିକଟସ୍ଥ ହସ୍ପିଟାଲ୍ ଦେଖନ୍ତୁ।',
    call112Title: 'ଜାତୀୟ ଜରୁରୀକାଳୀନ ନମ୍ବର: 112 (ଭାରତ)',
    call112Subtitle:
      'ଯଦି କେହି ତୁରନ୍ତ ବିପଦରେ ଅଛନ୍ତି, ତେବେ ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ। ଆପଣଙ୍କ ଫୋନ୍ ଓ ନେଟୱାର୍କ କଲ୍ ସଂଯୋଗ କରିବ।',
    call112Button: 'ଏବେ 112 କୁ କଲ୍ କରନ୍ତୁ',
    desktopCallNote: 'ଡେସ୍କଟପ୍‌ରେ କଲ୍ ସୁବିଧା ନଥିଲେ, ଆପଣଙ୍କ ଫୋନ୍‌ରୁ ତୁରନ୍ତ 112 ଡାଏଲ୍ କରନ୍ତୁ।',
    noReplaceWarning:
      'VaidyaX ଜରୁରୀକାଳୀନ ସେବାର ବିକଳ୍ପ ନୁହେଁ, ରୋଗ ନିରୂପଣ କରେ ନାହିଁ କିମ୍ବା ଆମ୍ବୁଲାନ୍ସ ପଠାଏ ନାହିଁ।',
    languageLabel: 'ଭାଷା ବାଛନ୍ତୁ',
    quickActionsTitle: '1. ଜରୁରୀକାଳୀନ ପରିସ୍ଥିତି ବାଛନ୍ତୁ (ଇଚ୍ଛାଧୀନ)',
    quickActionsNote: 'ଏଗୁଡ଼ିକ କେବଳ ପରିସ୍ଥିତି ଜଣାଇବା ପାଇଁ; ଚିକିତ୍ସା ନିରୂପଣ ନୁହେଁ।',
    quickActions: [
      {
        id: 'CHEST_PAIN',
        title: 'ଛାତିରେ ଯନ୍ତ୍ରଣା / ହୃଦ୍‌ଜନିତ ଜରୁରୀକାଳୀନ',
        promptText: 'ଛାତିରେ ଯନ୍ତ୍ରଣା କିମ୍ବା ସମ୍ଭାବ୍ୟ ହୃଦ୍‌ଜନିତ ଜରୁରୀକାଳୀନ ପରିସ୍ଥିତି ଦେଖାଦେଇଛି।',
        guidance: 'ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ। ବ୍ୟକ୍ତିଙ୍କୁ ଆରାମଦାୟକ ଅବସ୍ଥାରେ ବସାନ୍ତୁ ଓ ବିଶେଷଜ୍ଞଙ୍କ ନିର୍ଦ୍ଦେଶ ମାନନ୍ତୁ।',
      },
      {
        id: 'BREATHING_DIFFICULTY',
        title: 'ନିଶ୍ୱାସ ନେବାରେ କଷ୍ଟ',
        promptText: 'ନିଶ୍ୱାସ ନେବାରେ ଅତ୍ୟଧିକ କଷ୍ଟ ହେଉଛି।',
        guidance: 'ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ ଏବଂ ଜରୁରୀକାଳୀନ ସହାୟତା ନିର୍ଦ୍ଦେଶକୁ ଅନୁସରଣ କରନ୍ତୁ।',
      },
      {
        id: 'STROKE_SIGNS',
        title: 'ଷ୍ଟ୍ରୋକ୍‌ର ସମ୍ଭାବ୍ୟ ଲକ୍ଷଣ',
        promptText: 'ଷ୍ଟ୍ରୋକ୍‌ର ସମ୍ଭାବ୍ୟ ଲକ୍ଷଣ (ମୁହଁ ବଙ୍କା ହେବା, ହାତ ଦୁର୍ବଳ କିମ୍ବା କଥା କହିବାରେ କଷ୍ଟ) ଦେଖାଯାଉଛି।',
        guidance: 'ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ ଏବଂ ଲକ୍ଷଣ ଆରମ୍ଭ ସମୟ ମନେରଖନ୍ତୁ।',
      },
      {
        id: 'SEVERE_BLEEDING',
        title: 'ଅତ୍ୟଧିକ ରକ୍ତସ୍ରାବ',
        promptText: 'ଅତ୍ୟଧିକ ରକ୍ତସ୍ରାବ ହେଉଛି ଏବଂ ତୁରନ୍ତ ସହାୟତା ଆବଶ୍ୟକ।',
        guidance: 'ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ ଏବଂ ଜରୁରୀକାଳୀନ ଟିମ୍‌ର ନିର୍ଦ୍ଦେଶ ମାନନ୍ତୁ।',
      },
      {
        id: 'UNCONSCIOUS_SEIZURE',
        title: 'ଅଚେତ ହେବା / ବାତ ମାରିବା',
        promptText: 'ବ୍ୟକ୍ତି ଅଚେତ ଅଛନ୍ତି କିମ୍ବା ବାତ ମାରୁଛି।',
        guidance: 'ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ ଏବଂ ଆଖପାଖ ସ୍ଥାନ ସୁରକ୍ଷିତ ରଖନ୍ତୁ।',
      },
    ],
    reportTitle: '2. ପରିସ୍ଥିତି ବର୍ଣ୍ଣନା କରନ୍ତୁ (ଲେଖା କିମ୍ବା କଣ୍ଠସ୍ୱର)',
    textPlaceholder: 'କଣ ଘଟୁଛି ଏବଂ କେଉଁଠାରେ ସାହାଯ୍ୟ ଦରକାର ଲେଖନ୍ତୁ...',
    voiceStart: 'ଭଏସ୍ ଇନପୁଟ୍ ଆରମ୍ଭ କରନ୍ତୁ',
    voiceStop: 'ରେକର୍ଡିଂ ବନ୍ଦ କରନ୍ତୁ',
    voiceListening: 'ଶୁଣୁଅଛି... କୁହନ୍ତୁ ଏବଂ ତଳେ ଥିବା ଲେଖା ଯାଞ୍ଚ କରନ୍ତୁ।',
    voiceUnsupported: 'ଏହି ବ୍ରାଉଜର୍‌ରେ ଭଏସ୍ ଚିହ୍ନଟ ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ତଳେ ଟାଇପ୍ କରନ୍ତୁ।',
    voiceNote: 'ଅଡିଓ କେବଳ ଆପଣଙ୍କ ବ୍ରାଉଜର୍‌ରେ ପ୍ରକ୍ରିୟାକରଣ ହୁଏ; ସର୍ଭରରେ ସଂରକ୍ଷିତ ହୁଏ ନାହିଁ।',
    generateSummary: 'ଜରୁରୀକାଳୀନ ସାରାଂଶ ପ୍ରସ୍ତୁତ କରନ୍ତୁ',
    summaryTitle: '3. ବ୍ୟବହାରକାରୀ-ରିପୋର୍ଟ ସାରାଂଶ ଯାଞ୍ଚ ଓ ନିଶ୍ଚିତ କରନ୍ତୁ',
    summaryUserReportedBadge: 'ବ୍ୟବହାରକାରୀଙ୍କ ଦ୍ୱାରା ଦିଆଯାଇଥିବା ସୂଚନା (ଚିକିତ୍ସା ନିରୂପଣ ନୁହେଁ)',
    summaryCopy: 'ସାରାଂଶ କପି କରନ୍ତୁ',
    summaryCopied: 'କପି ହୋଇଗଲା!',
    summaryConfirm: 'ସାରାଂଶ ନିଶ୍ଚିତ କରନ୍ତୁ',
    summaryConfirmed: 'ସେୟାର ପାଇଁ ସାରାଂଶ ନିଶ୍ଚିତ',
    locationTitle: '4. ସ୍ପଷ୍ଟ ସ୍ଥାନ ସେୟାରିଂ',
    shareLocationBtn: 'ମୋର ବର୍ତ୍ତମାନ ସ୍ଥାନ ସେୟାର କରନ୍ତୁ',
    stopSharingBtn: 'ସ୍ଥାନ ସେୟାର ବନ୍ଦ କରନ୍ତୁ',
    copyLocationBtn: 'ସ୍ଥାନ କପି କରନ୍ତୁ',
    locationConsentNote:
      'ଆପଣ କ୍ଲିକ୍ କଲେ ହିଁ ସ୍ଥାନ ଅନୁମତି ମଗାଯିବ। ନିର୍ଦ୍ଦେଶାଙ୍କ ବାହ୍ୟ ଏଆଇ କୁ ପଠାଯାଏ ନାହିଁ।',
    nearbyHospitalsTitle: '5. ନିକଟସ୍ଥ ହସ୍ପିଟାଲ୍ (ସିନ୍ଥେଟିକ୍ ଡେମୋ ତଥ୍ୟ)',
    navigateBtn: 'ନେଭିଗେଟ୍ କରନ୍ତୁ',
  },
}
