export type AppLanguage = 'en' | 'hi' | 'or'

export const APP_LANGUAGES: Array<{ code: AppLanguage; label: string; shortLabel: string }> = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'hi', label: 'हिन्दी', shortLabel: 'HI' },
  { code: 'or', label: 'ଓଡ଼ିଆ', shortLabel: 'OR' },
]

/**
 * Comprehensive phrase-level dictionary for English, Hindi (हिन्दी), and Odia (ଓଡ଼ିଆ).
 * Keys are canonical English UI strings so every component can call `t(englishText)`
 * cleanly without breaking existing English test assertions when `language === 'en'`.
 */
export const UI_TRANSLATIONS: Record<string, { hi: string; or: string }> = {
  // Navigation & Shell
  'Dashboard': { hi: 'डैशबोर्ड', or: 'ଡ୍ୟାସବୋର୍ଡ' },
  'Emergency SOS': { hi: 'आपातकालीन SOS', or: 'ଜରୁରୀକାଳୀନ SOS' },
  'Ambulance Grid': { hi: 'एम्बुलेंस ग्रिड', or: 'ଆମ୍ବୁଲାନ୍ସ ଗ୍ରିଡ୍' },
  'Request Ambulance': { hi: 'एम्बुलेंस बुलाएँ', or: 'ଆମ୍ବୁଲାନ୍ସ ଡାକନ୍ତୁ' },
  'Care Finder': { hi: 'केयर फाइंडर', or: 'କେୟାର ଫାଇଣ୍ଡର' },
  'Hospitals': { hi: 'अस्पताल', or: 'ହସ୍ପିଟାଲ' },
  'Doctors': { hi: 'डॉक्टर', or: 'ଡାକ୍ତର' },
  'AI Assistant': { hi: 'AI सहायक', or: 'AI ସହାୟକ' },
  'My Profile': { hi: 'मेरी प्रोफ़ाइल', or: 'ମୋ ପ୍ରୋଫାଇଲ୍' },
  'My Bookings': { hi: 'मेरी बुकिंग', or: 'ମୋ ବୁକିଂ' },
  'HealthVault': { hi: 'हेल्थवॉल्ट', or: 'ହେଲ୍ଥଭଲ୍ଟ' },
  'Medical Records': { hi: 'मेडिकल रिकॉर्ड', or: 'ମେଡିକାଲ ରେକର୍ଡ' },
  'Consents': { hi: 'सहमतियाँ', or: 'ସମ୍ମତି' },
  'Availability': { hi: 'उपलब्धता', or: 'ଉପଲବ୍ଧତା' },
  'Prescriptions': { hi: 'प्रिस्क्रिप्शन', or: 'ପ୍ରେସକ୍ରିପସନ୍' },
  'Profile': { hi: 'प्रोफ़ाइल', or: 'ପ୍ରୋଫାଇଲ୍' },
  'Booking Requests': { hi: 'बुकिंग अनुरोध', or: 'ବୁକିଂ ଅନୁରୋଧ' },
  'Bed Inventory': { hi: 'बेड इन्वेंटरी', or: 'ବେଡ୍ ତାଲିକା' },
  'Hospital Profile': { hi: 'अस्पताल प्रोफ़ाइल', or: 'ହସ୍ପିଟାଲ ପ୍ରୋଫାଇଲ୍' },
  'Platform Overview': { hi: 'प्लेटफ़ॉर्म अवलोकन', or: 'ପ୍ଲାଟଫର୍ମ ସମୀକ୍ଷା' },
  'Fleet Management': { hi: 'फ्लीट प्रबंधन', or: 'ଫ୍ଲିଟ୍ ପରିଚାଳନା' },
  'Driver Console': { hi: 'ड्राइवर कंसोल', or: 'ଡ୍ରାଇଭର କନସୋଲ୍' },
  'Account': { hi: 'खाता', or: 'ଆକାଉଣ୍ଟ' },
  'Sign Out': { hi: 'साइन आउट', or: 'ସାଇନ୍ ଆଉଟ୍' },
  'Sign In': { hi: 'साइन इन', or: 'ସାଇନ୍ ଇନ୍' },
  'Home': { hi: 'होम', or: 'ହୋମ୍' },
  'Demo Prototype': { hi: 'डेमो प्रोटोटाइप', or: 'ଡେମୋ ପ୍ରୋଟୋଟାଇପ୍' },
  'Interactive Demo · Synthetic Data': { hi: 'इंटरैक्टिव डेमो · सिंथेटिक डेटा', or: 'ଇଣ୍ଟରାକ୍ଟିଭ୍ ଡେମୋ · ସିନ୍ଥେଟିକ୍ ଡାଟା' },
  'Healthcare Coordination': { hi: 'स्वास्थ्य समन्वय', or: 'ସ୍ୱାସ୍ଥ୍ୟ ସମନ୍ୱୟ' },
  'The Health Bridge': { hi: 'द हेल्थ ब्रिज', or: 'ଦି ହେଲ୍ଥ ବ୍ରିଜ୍' },
  'Language': { hi: 'भाषा', or: 'ଭାଷା' },

  // Roles
  'Patient': { hi: 'रोगी', or: 'ରୋଗୀ' },
  'Doctor': { hi: 'डॉक्टर', or: 'ଡାକ୍ତର' },
  'Hospital Admin': { hi: 'अस्पताल प्रशासक', or: 'ହସ୍ପିଟାଲ ପ୍ରଶାସକ' },
  'Platform Admin': { hi: 'प्लेटफ़ॉर्म प्रशासक', or: 'ପ୍ଲାଟଫର୍ମ ପ୍ରଶାସକ' },
  'Ambulance Driver': { hi: 'एम्बुलेंस ड्राइवर', or: 'ଆମ୍ବୁଲାନ୍ସ ଡ୍ରାଇଭର' },

  // Landing & Auth
  'Find Doctors': { hi: 'डॉक्टर खोजें', or: 'ଡାକ୍ତର ଖୋଜନ୍ତୁ' },
  'Find Hospitals': { hi: 'अस्पताल खोजें', or: 'ହସ୍ପିଟାଲ ଖୋଜନ୍ତୁ' },
  'Health Records': { hi: 'स्वास्थ्य रिकॉर्ड', or: 'ସ୍ୱାସ୍ଥ୍ୟ ରେକର୍ଡ' },
  'Create Account': { hi: 'खाता बनाएँ', or: 'ଆକାଉଣ୍ଟ ତିଆରି କରନ୍ତୁ' },
  'Register': { hi: 'रजिस्टर करें', or: 'ପଞ୍ଜୀକରଣ କରନ୍ତୁ' },
  'Email': { hi: 'ईमेल', or: 'ଇମେଲ୍' },
  'Password': { hi: 'पासवर्ड', or: 'ପାସୱାର୍ଡ' },
  'Welcome back': { hi: 'वापसी पर स्वागत है', or: 'ପୁନଃ ସ୍ୱାଗତ' },

  // SOS & Voice Assistant
  'VaidyaX Live Two-Way Voice Assistant': { hi: 'वैद्यएक्स लाइव टू-वे वॉयस असिस्टेंट', or: 'ବୈଦ୍ୟଏକ୍ସ ଲାଇଭ୍ ଦୁଇ-ପାଖିଆ ଭଏସ୍ ସହାୟକ' },
  'Ready': { hi: 'तैयार', or: 'ପ୍ରସ୍ତୁତ' },
  'Connecting to VaidyaX Live...': { hi: 'वैद्यएक्स लाइव से जुड़ रहा है...', or: 'ବୈଦ୍ୟଏକ୍ସ ଲାଇଭ୍ ସହିତ ସଂଯୋଗ ହେଉଛି...' },
  'VaidyaX Live Voice Connected': { hi: 'वैद्यएक्स लाइव वॉयस जुड़ा हुआ है', or: 'ବୈଦ୍ୟଏକ୍ସ ଲାଇଭ୍ ଭଏସ୍ ସଂଯୁକ୍ତ' },
  'Reconnecting...': { hi: 'पुनः जुड़ रहा है...', or: 'ପୁନଃ ସଂଯୋଗ ହେଉଛି...' },
  'Voice connection unavailable — Text Assistant Active': { hi: 'वॉयस कनेक्शन अनुपलब्ध — टेक्स्ट असिस्टेंट सक्रिय', or: 'ଭଏସ୍ ସଂଯୋଗ ଉପଲବ୍ଧ ନାହିଁ — ଟେକ୍ସଟ୍ ସହାୟକ ସକ୍ରିୟ' },
  'Connection Error': { hi: 'कनेक्शन त्रुटि', or: 'ସଂଯୋଗ ତ୍ରୁଟି' },
  'Session Ended': { hi: 'सत्र समाप्त', or: 'ସେସନ୍ ସମାପ୍ତ' },
  'Start Live Voice Session': { hi: 'लाइव वॉयस सत्र शुरू करें', or: 'ଲାଇଭ୍ ଭଏସ୍ ସେସନ୍ ଆରମ୍ଭ କରନ୍ତୁ' },
  'Mute Mic': { hi: 'माइक म्यूट करें', or: 'ମାଇକ୍ ମ୍ୟୁଟ୍ କରନ୍ତୁ' },
  'Unmute Mic': { hi: 'माइक अनम्यूट करें', or: 'ମାଇକ୍ ଅନମ୍ୟୁଟ୍ କରନ୍ତୁ' },
  'Interrupt': { hi: 'रोकें', or: 'ଅଟକାନ୍ତୁ' },
  'Retry Voice Connection': { hi: 'वॉयस कनेक्शन पुनः प्रयास करें', or: 'ଭଏସ୍ ସଂଯୋଗ ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ' },
  'End Voice Session': { hi: 'वॉयस सत्र समाप्त करें', or: 'ଭଏସ୍ ସେସନ୍ ଶେଷ କରନ୍ତୁ' },
  'End Session': { hi: 'सत्र समाप्त करें', or: 'ସେସନ୍ ଶେଷ କରନ୍ତୁ' },
  'Connecting voice channel...': { hi: 'वॉयस चैनल से जुड़ रहा है...', or: 'ଭଏସ୍ ଚ୍ୟାନେଲ୍ ସଂଯୋଗ ହେଉଛି...' },
  'Text assistant active': { hi: 'टेक्स्ट असिस्टेंट सक्रिय', or: 'ଟେକ୍ସଟ୍ ସହାୟକ ସକ୍ରିୟ' },
  'Microphone muted': { hi: 'माइक म्यूट है', or: 'ମାଇକ୍ ମ୍ୟୁଟ୍ ଅଛି' },
  'VaidyaX Live responding...': { hi: 'वैद्यएक्स लाइव उत्तर दे रहा है...', or: 'ବୈଦ୍ୟଏକ୍ସ ଲାଇଭ୍ ଉତ୍ତର ଦେଉଛି...' },
  'Processing request...': { hi: 'अनुरोध प्रोसेस हो रहा है...', or: 'ଅନୁରୋଧ ପ୍ରକ୍ରିୟାକରଣ ହେଉଛି...' },
  'Listening for your voice...': { hi: 'आपकी आवाज़ सुन रहा है...', or: 'ଆପଣଙ୍କ ସ୍ୱର ଶୁଣୁଛି...' },
  'Text message in Live session': { hi: 'लाइव सत्र में टेक्स्ट संदेश', or: 'ଲାଇଭ୍ ସେସନ୍ ରେ ଟେକ୍ସଟ୍ ସନ୍ଦେଶ' },
  'Text message (Text Assistant Fallback)': { hi: 'टेक्स्ट संदेश (टेक्स्ट असिस्टेंट फ़ॉलबैक)', or: 'ଟେକ୍ସଟ୍ ସନ୍ଦେଶ (ଟେକ୍ସଟ୍ ସହାୟକ ଫଲବ୍ୟାକ୍)' },
  'Ask about matched hospitals, doctors, or slots...': { hi: 'अस्पतालों, डॉक्टरों या स्लॉट के बारे में पूछें...', or: 'ହସ୍ପିଟାଲ, ଡାକ୍ତର କିମ୍ବା ସ୍ଲଟ୍ ବିଷୟରେ ପଚାରନ୍ତୁ...' },
  'Send': { hi: 'भेजें', or: 'ପଠାନ୍ତୁ' },
  'Assistant': { hi: 'सहायक', or: 'ସହାୟକ' },
  'Nearby Healthcare Facilities': { hi: 'नजदीकी स्वास्थ्य सुविधाएँ', or: 'ନିକଟସ୍ଥ ସ୍ୱାସ୍ଥ୍ୟ କେନ୍ଦ୍ର' },
  'Search': { hi: 'खोजें', or: 'ଖୋଜନ୍ତୁ' },
  'Refresh': { hi: 'रिफ्रेश करें', or: 'ରିଫ୍ରେସ୍' },
  'View Details': { hi: 'विवरण देखें', or: 'ବିବରଣୀ ଦେଖନ୍ତୁ' },
  'Road Route': { hi: 'सड़क मार्ग', or: 'ରାସ୍ତା ମାର୍ଗ' },
  'Clear Route': { hi: 'मार्ग साफ़ करें', or: 'ମାର୍ଗ ସଫା କରନ୍ତୁ' },
  'Start Live Navigation': { hi: 'लाइव नेविगेशन शुरू करें', or: 'ଲାଇଭ୍ ନେଭିଗେସନ୍ ଆରମ୍ଭ କରନ୍ତୁ' },
  'Emergency-marked only': { hi: 'केवल आपातकालीन', or: 'କେବଳ ଜରୁରୀକାଳୀନ' },

  // AI Assistant
  'AI Healthcare Navigation': { hi: 'AI स्वास्थ्य नेविगेशन', or: 'AI ସ୍ୱାସ୍ଥ୍ୟ ନେଭିଗେସନ୍' },
  'Speak or type in any language (English, Hindi, Odia, or regional languages) to discover hospitals, view live map routes, and book doctor appointment slots directly.': {
    hi: 'अस्पताल खोजने, लाइव मैप रूट देखने और डॉक्टर अपॉइंटमेंट स्लॉट बुक करने के लिए किसी भी भाषा (अंग्रेज़ी, हिंदी, उड़िया) में बोलें या लिखें।',
    or: 'ହସ୍ପିଟାଲ ଖୋଜିବା, ଲାଇଭ୍ ମ୍ୟାପ୍ ରୁଟ୍ ଦେଖିବା ଏବଂ ଡାକ୍ତର ଆପଏଣ୍ଟମେଣ୍ଟ ସ୍ଲଟ୍ ବୁକ୍ କରିବା ପାଇଁ ଯେକୌଣସି ଭାଷାରେ (ଇଂରାଜୀ, ହିନ୍ଦୀ, ଓଡ଼ିଆ) କୁହନ୍ତୁ କିମ୍ବା ଲେଖନ୍ତୁ।',
  },
  'VaidyaX Multilingual Navigation Assistant': { hi: 'वैद्यएक्स बहुभाषी नेविगेशन सहायक', or: 'ବୈଦ୍ୟଏକ୍ସ ବହୁଭାଷୀ ନେଭିଗେସନ୍ ସହାୟକ' },
  'English · हिंदी · ଓଡ଼ିଆ · Healthcare navigation only (not medical diagnosis)': {
    hi: 'अंग्रेज़ी · हिन्दी · ଓଡ଼ିଆ · केवल स्वास्थ्य नेविगेशन (चिकित्सीय निदान नहीं)',
    or: 'ଇଂରାଜୀ · ହିନ୍ଦୀ · ଓଡ଼ିଆ · କେବଳ ସ୍ୱାସ୍ଥ୍ୟ ନେଭିଗେସନ୍ (ଡାକ୍ତରୀ ନିଦାନ ନୁହେଁ)',
  },
  'Reset': { hi: 'रीसेट', or: 'ରିସେଟ୍' },

  // Ambulance Grid & Quick Dispatch
  'VaidyaX Ambulance Grid': { hi: 'वैद्यएक्स एम्बुलेंस ग्रिड', or: 'ବୈଦ୍ୟଏକ୍ସ ଆମ୍ବୁଲାନ୍ସ ଗ୍ରିଡ୍' },
  'SIMULATION MODE — SYNTHETIC DATA': { hi: 'सिमुलेशन मोड — सिंथेटिक डेटा', or: 'ସିମୁଲେସନ୍ ମୋଡ୍ — ସିନ୍ଥେଟିକ୍ ଡାଟା' },
  'LIVE OPERATIONS — AUTHENTICATED VEHICLE DATA': { hi: 'लाइव संचालन — प्रमाणित वाहन डेटा', or: 'ଲାଇଭ୍ ପରିଚାଳନା — ପ୍ରମାଣିତ ଯାନ ଡାଟା' },
  'Start Simulation': { hi: 'सिमुलेशन शुरू करें', or: 'ସିମୁଲେସନ୍ ଆରମ୍ଭ କରନ୍ତୁ' },
  'Pause': { hi: 'रोकें', or: 'ବିରାମ' },
  'Resume': { hi: 'जारी रखें', or: 'ପୁନଃ ଆରମ୍ଭ' },
  'Generate Emergency': { hi: 'आपातकाल उत्पन्न करें', or: 'ଜରୁରୀକାଳୀନ ସୃଷ୍ଟି କରନ୍ତୁ' },
  'Clear Completed': { hi: 'पूर्ण किए गए हटाएँ', or: 'ସମ୍ପୂର୍ଣ୍ଣ ହଟାନ୍ତୁ' },
  'Fit Fleet': { hi: 'फ्लीट फिट करें', or: 'ଫ୍ଲିଟ୍ ଫିଟ୍ କରନ୍ତୁ' },
  'Book & Dispatch Ambulance': { hi: 'एम्बुलेंस बुक और डिस्पैच करें', or: 'ଆମ୍ବୁଲାନ୍ସ ବୁକ୍ ଓ ଡିସପ୍ୟାଚ୍ କରନ୍ତୁ' },
  'Cancel': { hi: 'रद्द करें', or: 'ବାତିଲ୍ କରନ୍ତୁ' },
  'Cancel Request': { hi: 'अनुरोध रद्द करें', or: 'ଅନୁରୋଧ ବାତିଲ୍ କରନ୍ତୁ' },
  'Full Tracker': { hi: 'पूर्ण ट्रैकर', or: 'ସମ୍ପୂର୍ଣ୍ଣ ଟ୍ରାକର୍' },
  'Sign in to Dispatch': { hi: 'डिस्पैच के लिए साइन इन करें', or: 'ଡିସପ୍ୟାଚ୍ ପାଇଁ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ' },
  'SOS CareGrid Ambulance Dispatch & Moving Fleet': { hi: 'SOS केयरग्रिड एम्बुलेंस डिस्पैच और मूविंग फ्लीट', or: 'SOS କେୟାରଗ୍ରିଡ୍ ଆମ୍ବୁଲାନ୍ସ ଡିସପ୍ୟାଚ୍ ଓ ଚଳନ୍ତା ଫ୍ଲିଟ୍' },
  'AI Assistant CareGrid Ambulance Dispatch & Moving Fleet': { hi: 'AI सहायक केयरग्रिड एम्बुलेंस डिस्पैच और मूविंग फ्लीट', or: 'AI ସହାୟକ କେୟାରଗ୍ରିଡ୍ ଆମ୍ବୁଲାନ୍ସ ଡିସପ୍ୟାଚ୍ ଓ ଚଳନ୍ତା ଫ୍ଲିଟ୍' },
  'Hospital Panel — CareGrid Ambulance Dispatch & Moving Fleet': { hi: 'अस्पताल पैनल — केयरग्रिड एम्बुलेंस डिस्पैच और मूविंग फ्लीट', or: 'ହସ୍ପିଟାଲ ପ୍ୟାନେଲ୍ — କେୟାରଗ୍ରିଡ୍ ଆମ୍ବୁଲାନ୍ସ ଡିସପ୍ୟାଚ୍ ଓ ଚଳନ୍ତା ଫ୍ଲିଟ୍' },
  'CareGrid ML Ambulance Dispatch & Live Fleet': { hi: 'केयरग्रिड ML एम्बुलेंस डिस्पैच और लाइव फ्लीट', or: 'କେୟାରଗ୍ରିଡ୍ ML ଆମ୍ବୁଲାନ୍ସ ଡିସପ୍ୟାଚ୍ ଓ ଲାଇଭ୍ ଫ୍ଲିଟ୍' },
  'Request Ambulance (CareGrid)': { hi: 'एम्बुलेंस अनुरोध (केयरग्रिड)', or: 'ଆମ୍ବୁଲାନ୍ସ ଅନୁରୋଧ (କେୟାରଗ୍ରିଡ୍)' },
  'Emergency Category': { hi: 'आपातकालीन श्रेणी', or: 'ଜରୁରୀକାଳୀନ ବର୍ଗ' },
  'Situation Notes (Optional)': { hi: 'स्थिति नोट्स (वैकल्पिक)', or: 'ପରିସ୍ଥିତି ସୂଚନା (ଇଚ୍ଛାଧୀନ)' },
  'Contact Phone (Optional)': { hi: 'संपर्क फ़ोन (वैकल्पिक)', or: 'ଯୋଗାଯୋଗ ଫୋନ୍ (ଇଚ୍ଛାଧୀନ)' },
  'Pickup Location': { hi: 'पिकअप स्थान', or: 'ପିକଅପ୍ ସ୍ଥାନ' },
  'Use My GPS Location': { hi: 'मेरा GPS स्थान उपयोग करें', or: 'ମୋ GPS ସ୍ଥାନ ବ୍ୟବହାର କରନ୍ତୁ' },
  'Go On Duty': { hi: 'ड्यूटी पर जाएँ', or: 'ଡ୍ୟୁଟି ଆରମ୍ଭ କରନ୍ତୁ' },
  'Go Off Duty': { hi: 'ड्यूटी से हटें', or: 'ଡ୍ୟୁଟି ବନ୍ଦ କରନ୍ତୁ' },
  'Share Live GPS': { hi: 'लाइव GPS साझा करें', or: 'ଲାଇଭ୍ GPS ସେୟାର୍ କରନ୍ତୁ' },
  'Stop GPS Sharing': { hi: 'GPS साझा करना रोकें', or: 'GPS ସେୟାର୍ ବନ୍ଦ କରନ୍ତୁ' },
  'Accept Assignment': { hi: 'असाइनमेंट स्वीकार करें', or: 'ଦାୟିତ୍ୱ ଗ୍ରହଣ କରନ୍ତୁ' },
  'Reject Assignment': { hi: 'असाइनमेंट अस्वीकार करें', or: 'ଦାୟିତ୍ୱ ପ୍ରତ୍ୟାଖ୍ୟାନ କରନ୍ତୁ' },
  'Complete Mission': { hi: 'मिशन पूरा करें', or: 'ମିଶନ୍ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ' },

  // Hospital Directory
  'Hospital Directory': { hi: 'अस्पताल निर्देशिका', or: 'ହସ୍ପିଟାଲ ତାଲିକା' },
  'Search synthetic Odisha hospitals by name, locality, type, and bed availability.': {
    hi: 'नाम, क्षेत्र, प्रकार और बेड उपलब्धता के आधार पर ओडिशा के सिंथेटिक अस्पताल खोजें।',
    or: 'ନାମ, ଅଞ୍ଚଳ, ପ୍ରକାର ଏବଂ ବେଡ୍ ଉପଲବ୍ଧତା ଅନୁସାରେ ଓଡ଼ିଶାର ସିନ୍ଥେଟିକ୍ ହସ୍ପିଟାଲ ଖୋଜନ୍ତୁ।',
  },
  'Inspect Bed Inventory & Details': { hi: 'बेड इन्वेंटरी और विवरण देखें', or: 'ବେଡ୍ ତାଲିକା ଓ ବିବରଣୀ ଦେଖନ୍ତୁ' },
  'Dispatch Ambulance to Hospital': { hi: 'अस्पताल के लिए एम्बुलेंस भेजें', or: 'ହସ୍ପିଟାଲକୁ ଆମ୍ବୁଲାନ୍ସ ପଠାନ୍ତୁ' },
  'Doctors Directory': { hi: 'डॉक्टर निर्देशिका', or: 'ଡାକ୍ତର ତାଲିକା' },

  // Dashboard & Profile
  'Patient Dashboard': { hi: 'रोगी डैशबोर्ड', or: 'ରୋଗୀ ଡ୍ୟାସବୋର୍ଡ' },
  'Doctor Dashboard': { hi: 'डॉक्टर डैशबोर्ड', or: 'ଡାକ୍ତର ଡ୍ୟାସବୋର୍ଡ' },
  'Hospital Dashboard': { hi: 'अस्पताल डैशबोर्ड', or: 'ହସ୍ପିଟାଲ ଡ୍ୟାସବୋର୍ଡ' },
  'Platform Administration': { hi: 'प्लेटफ़ॉर्म प्रशासन', or: 'ପ୍ଲାଟଫର୍ମ ପ୍ରଶାସନ' },
}

export function translateText(englishText: string, language: AppLanguage): string {
  if (language === 'en') return englishText
  const entry = UI_TRANSLATIONS[englishText]
  if (!entry) return englishText
  return entry[language] ?? englishText
}
