window.RakshaI18n = (() => {
  const L = {
    en: {
      n: 'English',
      hi: 'Namaste! I am Raksha. Ask me anything about this cover.',
      q: ['What does hospital cash pay?', 'Is my diabetes covered?', 'When does cover start?'],
      a: [
        '₹1,000 for each day you are in hospital, up to 30 days a year. It goes to your bank, whatever the bill.',
        'Hospital stays because of diabetes are covered only after a 24-month waiting period. Accidents are covered from day one.',
        'Accident cover starts today. Illness cover starts after 30 days.'
      ],
      flag: [0, 1, 1],
      sp: 'en-IN'
    },
    hi: {
      n: 'हिन्दी',
      hi: 'नमस्ते! मैं रक्षा हूँ। इस कवर के बारे में कुछ भी पूछिए।',
      q: ['अस्पताल कैश में क्या मिलेगा?', 'क्या मेरी डायबिटीज़ कवर है?', 'कवर कब शुरू होगा?'],
      a: [
        'अस्पताल में भर्ती हर दिन के लिए ₹1,000, साल में 30 दिन तक। बिल चाहे जितना हो, पैसा सीधे आपके बैंक में।',
        'डायबिटीज़ की वजह से भर्ती होने पर कवर 24 महीने के इंतज़ार के बाद ही मिलेगा। दुर्घटना पहले दिन से कवर है।',
        'दुर्घटना कवर आज से शुरू। बीमारी का कवर 30 दिन बाद शुरू।'
      ],
      flag: [0, 1, 1],
      sp: 'hi-IN'
    },
    kn: {
      n: 'ಕನ್ನಡ',
      hi: 'ನಮಸ್ಕಾರ! ನಾನು ರಕ್ಷಾ. ಈ ಕವರ್ ಬಗ್ಗೆ ಏನು ಬೇಕಾದರೂ ಕೇಳಿ.',
      q: ['ಆಸ್ಪತ್ರೆ ಕ್ಯಾಶ್‌ನಲ್ಲಿ ಏನು ಸಿಗುತ್ತದೆ?', 'ನನ್ನ ಮಧುಮೇಹ ಕವರ್ ಆಗುತ್ತದೆಯೇ?', 'ಕವರ್ ಯಾವಾಗ ಆರಂಭ?'],
      a: [
        'ಆಸ್ಪತ್ರೆಯಲ್ಲಿ ದಾಖಲಾದ ಪ್ರತಿ ದಿನಕ್ಕೆ ₹1,000, ವರ್ಷಕ್ಕೆ 30 ದಿನಗಳವರೆಗೆ. ಹಣ ನೇರವಾಗಿ ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಖಾತೆಗೆ.',
        'ಮಧುಮೇಹದಿಂದ ಆಸ್ಪತ್ರೆಗೆ ದಾಖಲಾದರೆ 24 ತಿಂಗಳ ಕಾಯುವ ಅವಧಿಯ ನಂತರವೇ ಕವರ್. ಅಪಘಾತ ಮೊದಲ ದಿನದಿಂದಲೇ ಕವರ್.',
        'ಅಪಘಾತ ಕವರ್ ಇಂದಿನಿಂದಲೇ ಆರಂಭ. ಅನಾರೋಗ್ಯ ಕವರ್ 30 ದಿನಗಳ ನಂತರ ಆರಂಭ.'
      ],
      flag: [0, 1, 1],
      sp: 'kn-IN'
    }
  };

  const UI = {
    en: {
      brandSub: 'AI-Powered Insurance for Everyday India',
      presenterMode: 'Presenter Mode',
      nav: {
        dashboard: 'Dashboard',
        shop: '1. Shop AI',
        family: '2. Family AI',
        moment: '3. Context Engine',
        wallet: 'Insurance Wallet',
        claims: 'AI Claims',
        admin: 'Admin'
      },
      fab: 'Ask Raksha AI',
      drawerTitle: 'Raksha AI Assistant',
      drawerSub: 'Grounded in approved policy terms',
      drawerWelcome: 'Namaste! Ask me about hospital cash, waiting periods, shop cover, or claim documents.',
      drawerPlaceholder: 'Ask a question...',
      drawerAsk: 'Ask',
      close: 'Close',
      langChanged: 'Language switched to English',
      dashGreeting: 'Namaste',
      dashSub: 'Simple, transparent micro-insurance for Indian shops, families, and everyday payments.',
      signedInAs: 'Signed in as',
      kpiPolicies: 'Active Policies',
      kpiCover: 'Total Active Cover',
      kpiPremium: 'Annual Premiums',
      kpiClaims: 'Open Claims',
      availableProducts: 'Available Insurance Products',
      quickActions: 'Quick Actions',
      activePoliciesTitle: 'Active Policies',
      recentTxClaims: 'Recent Transactions & Claims',
      scanShopBtn: 'Scan Shop Stock',
      askFamilyBtn: 'Ask Family AI',
      startClaimBtn: 'Start / Track Claim',
      shopTitle: '1. AI-Powered Shop Insurance',
      shopSub: 'Upload a shop walkthrough video or photo, verify AI-detected inventory, and size fire, burglary & flood cover accurately.',
      uploadMediaBtn: 'Upload Shop Image / Video',
      sampleScanBtn: 'Run Sample Kirana Scan',
      analyzeMediaBtn: 'Analyze Uploaded Media',
      invTableTitle: 'Interactive AI Inventory Dashboard',
      famLangLabel: 'Customer Language / भाषा / ಭಾಷೆ',
      famPdfTitle: 'Insurance Policy PDF Analyzer',
      famPdfUpload: 'Upload Policy PDF / Text',
      famChoosePlan: 'Choose Family Protection Plan',
      famConsentPay: 'Consent & Counter Payment',
      famAskPlaceholder: 'Ask about coverage, diabetes waiting period, exclusions, or claims…',
      famAskBtn: 'Ask Raksha',
      famSpeakBtn: 'Read Welcome',
      momentTitle: '3. Context-Aware Insurance Engine',
      momentSub: 'Evaluates payment moments with risk & relevance scoring, ethical distress safeguards, and zero auto-added checkouts.',
      walletTitle: 'Insurance Wallet',
      walletSub: 'All your active policies, coverage terms, renewal reminders, downloadable summaries, and payment history.',
      claimsTitle: 'AI Claim Management',
      claimsSub: 'Start claims, upload documents for automatic field extraction, spot missing paperwork early, and track claim progress.',
      adminTitle: 'Admin & Compliance Console',
      adminSub: 'Role-based access control enforced. Monitor users, shopkeeper POSP verification, policies, AI stats, and security alerts.'
    },
    hi: {
      brandSub: 'हर भारतीय के लिए सरल AI बीमा मंच',
      presenterMode: 'प्रस्तुति मोड',
      nav: {
        dashboard: 'डैशबोर्ड',
        shop: '1. दुकान AI',
        family: '2. परिवार AI',
        moment: '3. स्मार्ट सुझाव',
        wallet: 'बीमा वॉलेट',
        claims: 'AI क्लेम',
        admin: 'एडमिन'
      },
      fab: 'रक्षा AI से पूछें',
      drawerTitle: 'रक्षा AI सहायक',
      drawerSub: 'स्वीकृत पॉलिसी नियमों पर आधारित',
      drawerWelcome: 'नमस्ते! अस्पताल कैश, प्रतीक्षा अवधि, दुकान कवर या क्लेम दस्तावेज़ों के बारे में पूछें।',
      drawerPlaceholder: 'अपना सवाल लिखें...',
      drawerAsk: 'पूछें',
      close: 'बंद करें',
      langChanged: 'भाषा हिन्दी में बदल दी गई है',
      dashGreeting: 'नमस्ते',
      dashSub: 'भारतीय दुकानों, परिवारों और रोज़मर्रा के भुगतान के लिए सरल और पारदर्शी सूक्ष्म-बीमा।',
      signedInAs: 'वर्तमान उपयोगकर्ता भूमिका',
      kpiPolicies: 'सक्रिय पॉलिसियाँ',
      kpiCover: 'कुल सक्रिय कवर',
      kpiPremium: 'वार्षिक प्रीमियम',
      kpiClaims: 'सक्रिय क्लेम',
      availableProducts: 'उपलब्ध बीमा योजनाएँ',
      quickActions: 'त्वरित कार्य',
      activePoliciesTitle: 'सक्रिय पॉलिसियाँ',
      recentTxClaims: 'हाल के लेन-देन और क्लेम',
      scanShopBtn: 'दुकान स्टॉक स्कैन करें',
      askFamilyBtn: 'परिवार AI से पूछें',
      startClaimBtn: 'क्लेम शुरू / ट्रैक करें',
      shopTitle: '1. AI दुकान स्टॉक बीमा',
      shopSub: 'दुकान का वीडियो या फ़ोटो अपलोड करें, AI द्वारा पहचाने गए स्टॉक की पुष्टि करें और सही कवर चुनें।',
      uploadMediaBtn: 'दुकान फ़ोटो / वीडियो अपलोड करें',
      sampleScanBtn: 'सैंपल किराना स्कैन चलाएँ',
      analyzeMediaBtn: 'अपलोड किया गया मीडिया जाँचें',
      invTableTitle: 'इंटरैक्टिव AI इन्वेंटरी डैशबोर्ड',
      famLangLabel: 'ग्राहक की भाषा चुनें',
      famPdfTitle: 'पॉलिसी PDF विश्लेषक',
      famPdfUpload: 'पॉलिसी PDF / टेक्स्ट अपलोड करें',
      famChoosePlan: 'परिवार सुरक्षा योजना चुनें',
      famConsentPay: 'सहमति और काउंटर भुगतान',
      famAskPlaceholder: 'कवर, डायबिटीज़ प्रतीक्षा अवधि, अपवाद या क्लेम के बारे में पूछें…',
      famAskBtn: 'रक्षा से पूछें',
      famSpeakBtn: 'स्वागत सुनें',
      momentTitle: '3. संदर्भ-आधारित स्मार्ट बीमा इंजन',
      momentSub: 'जोखिम और प्रासंगिकता स्कोरिंग, चिकित्सा-संकट सुरक्षा नियम और बिना स्वतः जोड़े जाने वाले चेकआउट।',
      walletTitle: 'बीमा वॉलेट',
      walletSub: 'आपकी सभी सक्रिय पॉलिसियाँ, नवीनीकरण रिमाइंडर, डाउनलोड करने योग्य सारांश और भुगतान इतिहास।',
      claimsTitle: 'AI क्लेम प्रबंधन',
      claimsSub: 'क्लेम शुरू करें, दस्तावेज़ अपलोड करें, छूटे कागज़ात पहचानें और क्लेम स्थिति ट्रैक करें।',
      adminTitle: 'एडमिन और अनुपालन कंसोल',
      adminSub: 'भूमिका-आधारित पहुँच नियंत्रण। उपयोगकर्ता, POSP सत्यापन, पॉलिसियाँ और सुरक्षा अलर्ट देखें।'
    },
    kn: {
      brandSub: 'ದೈನಂದಿನ ಭಾರತಕ್ಕಾಗಿ AI-ಆಧಾರಿತ ವಿಮೆ',
      presenterMode: 'ಪ್ರಸ್ತುತಿ ಮೋಡ್',
      nav: {
        dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
        shop: '1. ಅಂಗಡಿ AI',
        family: '2. ಕುಟುಂಬ AI',
        moment: '3. ಸಂದರ್ಭ ಎಂಜಿನ್',
        wallet: 'ವಿಮಾ ವಾಲೆಟ್',
        claims: 'AI ಕ್ಲೇಮ್',
        admin: 'ಅಡ್ಮಿನ್'
      },
      fab: 'ರಕ್ಷಾ AI ಕೇಳಿ',
      drawerTitle: 'ರಕ್ಷಾ AI ಸಹಾಯಕ',
      drawerSub: 'ಅನುಮೋದಿತ ಪಾಲಿಸಿ ನಿಯಮಗಳ ಆಧಾರಿತ',
      drawerWelcome: 'ನಮಸ್ಕಾರ! ಆಸ್ಪತ್ರೆ ನಗದು, ಕಾಯುವ ಅವಧಿ, ಅಂಗಡಿ ವಿಮೆ ಅಥವಾ ಕ್ಲೇಮ್ ದಾಖಲೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.',
      drawerPlaceholder: 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ...',
      drawerAsk: 'ಕೇಳಿ',
      close: 'ಮುಚ್ಚಿ',
      langChanged: 'ಭಾಷೆಯನ್ನು ಕನ್ನಡಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗಿದೆ',
      dashGreeting: 'ನಮಸ್ಕಾರ',
      dashSub: 'ಭಾರತೀಯ ಅಂಗಡಿಗಳು, ಕುಟುಂಬಗಳು ಮತ್ತು ದೈನಂದಿನ ಪಾವತಿಗಳಿಗಾಗಿ ಸರಳ, ಪಾರದರ್ಶಕ ವಿಮೆ.',
      signedInAs: 'ಪ್ರಸ್ತುತ ಪಾತ್ರ',
      kpiPolicies: 'ಸಕ್ರಿಯ ಪಾಲಿಸಿಗಳು',
      kpiCover: 'ಒಟ್ಟು ಸಕ್ರಿಯ ಕವರ್',
      kpiPremium: 'ವಾರ್ಷಿಕ ಪ್ರೀಮಿಯಂ',
      kpiClaims: 'ಬಾಕಿ ಕ್ಲೇಮ್‌ಗಳು',
      availableProducts: 'ಲಭ್ಯವಿರುವ ವಿಮಾ ಯೋಜನೆಗಳು',
      quickActions: 'ತ್ವರಿತ ಕ್ರಿಯೆಗಳು',
      activePoliciesTitle: 'ಸಕ್ರಿಯ ಪಾಲಿಸಿಗಳು',
      recentTxClaims: 'ಇತ್ತೀಚಿನ ವಹಿವಾಟು ಮತ್ತು ಕ್ಲೇಮ್‌ಗಳು',
      scanShopBtn: 'ಅಂಗಡಿ ಸ್ಟಾಕ್ ಸ್ಕ್ಯಾನ್',
      askFamilyBtn: 'ಕುಟುಂಬ AI ಕೇಳಿ',
      startClaimBtn: 'ಕ್ಲೇಮ್ ಪ್ರಾರಂಭಿಸಿ / ಟ್ರ್ಯಾಕ್ ಮಾಡಿ',
      shopTitle: '1. AI ಅಂಗಡಿ ಸ್ಟಾಕ್ ವಿಮೆ',
      shopSub: 'ಅಂಗಡಿಯ ಫೋಟೋ ಅಥವಾ ವೀಡಿಯೊ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ, AI ಗುರುತಿಸಿದ ದಾಸ್ತಾನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಸರಿಯಾದ ಕವರ್ ಪಡೆಯಿರಿ.',
      uploadMediaBtn: 'ಅಂಗಡಿ ಫೋಟೋ / ವೀಡಿಯೊ ಅಪ್‌ಲೋಡ್',
      sampleScanBtn: 'ಮಾದರಿ ಕಿರಾಣಿ ಸ್ಕ್ಯಾನ್',
      analyzeMediaBtn: 'ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ಮೀಡಿಯಾ ವಿಶ್ಲೇಷಿಸಿ',
      invTableTitle: 'ಸಂವಾದಾತ್ಮಕ AI ದಾಸ್ತಾನು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      famLangLabel: 'ಗ್ರಾಹಕರ ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ',
      famPdfTitle: 'ವಿಮಾ ಪಾಲಿಸಿ PDF ವಿಶ್ಲೇಷಕ',
      famPdfUpload: 'ಪಾಲಿಸಿ PDF / ಪಠ್ಯ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
      famChoosePlan: 'ಕುಟುಂಬ ರಕ್ಷಣಾ ಯೋಜನೆ ಆರಿಸಿ',
      famConsentPay: 'ಒಪ್ಪಿಗೆ ಮತ್ತು ಕೌಂಟರ್ ಪಾವತಿ',
      famAskPlaceholder: 'ಕವರೇಜ್, ಮಧುಮೇಹ ಕಾಯುವ ಅವಧಿ, ವಿನಾಯಿತಿ ಅಥವಾ ಕ್ಲೇಮ್ ಬಗ್ಗೆ ಕೇಳಿ…',
      famAskBtn: 'ರಕ್ಷಾ ಕೇಳಿ',
      famSpeakBtn: 'ಸ್ವಾಗತ ಕೇಳಿ',
      momentTitle: '3. ಸಂದರ್ಭ-ಆಧಾರಿತ ವಿಮಾ ಎಂಜಿನ್',
      momentSub: 'ಅಪಾಯ ಮತ್ತು ಪ್ರಸ್ತುತತೆ ಸ್ಕೋರಿಂಗ್, ವೈದ್ಯಕೀಯ ಸಂಕಷ್ಟ ರಕ್ಷಣೆ ಮತ್ತು ಸ್ವಯಂ-ಸೇರಿಸದ ಚೆಕ್‌ಔಟ್.',
      walletTitle: 'ವಿಮಾ ವಾಲೆಟ್',
      walletSub: 'ನಿಮ್ಮ ಎಲ್ಲಾ ಸಕ್ರಿಯ ಪಾಲಿಸಿಗಳು, ನವೀಕರಣ ಜ್ಞಾಪನೆಗಳು, ಡೌನ್‌ಲೋಡ್ ಸಾರಾಂಶಗಳು ಮತ್ತು ಪಾವತಿ ಇತಿಹಾಸ.',
      claimsTitle: 'AI ಕ್ಲೇಮ್ ನಿರ್ವಹಣೆ',
      claimsSub: 'ಕ್ಲೇಮ್ ಪ್ರಾರಂಭಿಸಿ, ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ, ಬಾಕಿ ದಾಖಲೆಗಳನ್ನು ಗುರುತಿಸಿ ಮತ್ತು ಸ್ಥಿತಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.',
      adminTitle: 'ಅಡ್ಮಿನ್ ಮತ್ತು ಅನುಸರಣೆ ಕನ್ಸೋಲ್',
      adminSub: 'ಪಾತ್ರ-ಆಧಾರಿತ ಪ್ರವೇಶ ನಿಯಂತ್ರಣ. ಬಳಕೆದಾರರು, POSP ಪರಿಶೀಲನೆ, ಪಾಲಿಸಿಗಳು ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳನ್ನು ನೋಡಿ.'
    }
  };

  function t(lang, key) {
    const dict = UI[lang] || UI.en;
    const parts = key.split('.');
    let cur = dict;
    for (const p of parts) cur = cur?.[p];
    if (cur != null) return cur;
    let fallback = UI.en;
    for (const p of parts) fallback = fallback?.[p];
    return fallback ?? key;
  }

  const familyCopy = {
    en: {
      title: 'Family cover sold by a trusted shopkeeper',
      lede: 'A certified shopkeeper sells hospital cash and accident cover to regular customers. The AI explains it in their language and is honest about what is not covered.',
      notes: { see: 'What the customer sees', ai: 'What the AI does' },
      tab: 'Family',
      tabSub: 'Sold at the counter',
      steps: [
        { n: 'At the counter', see: 'The shopkeeper’s merchant app shows their Point of Sales Person certificate and a “New family cover” button. The customer picks a language.', ai: 'Checks the shopkeeper’s certification is valid before the sell flow opens.' },
        { n: 'Choose cover', see: 'Three simple products and a family bundle at about ₹100 a month.', ai: 'Suggests the bundle for a family of four; does not push life cover unless asked.' },
        { n: 'Ask Raksha', see: 'The customer taps the mic or a question, and hears the answer in their own language.', ai: 'Answers by voice in English, Hindi or Kannada, and flags waiting periods and exclusions in orange every time they apply.' },
        { n: 'Consent and pay', see: 'The customer confirms, then pays by scanning the shop’s UPI QR. The premium goes directly to the insurer.', ai: 'Reads the key exclusions aloud once more before the consent tick is allowed.' },
        { n: 'Claim help', see: 'Months later: a hospital stay. The app lists exactly which papers to upload and tracks the claim.', ai: 'Reads the discharge summary, checks it against the policy, and tells the customer what is missing before they submit.' }
      ],
      pilot: { h: 'Pilot: 100 certified shopkeepers', target: 'Target', targetValue: '10 / shop', kill: 'Kill below', killValue: '3 / shop', p: 'Pass if shopkeepers average at least 10 paid policies each in 60 days.' },
      nav: { back: 'Back', next: 'Next step', nextTrack: 'Next track', restart: 'Start over' },
      disclaimer: 'Concept demo. Sample values shown; simulation badges indicate non-live AI or payment rails.',
      phone: {
        cert: 'Certified Point of Sales Person · Paytm Insurance Broking · valid to Mar 2028',
        newCover: 'New family cover',
        customer: 'Customer: Lakshmi, regular since 2023 (sample)',
        language: 'Customer’s language',
        start: 'Start',
        choose: 'Choose cover',
        forFamily: 'For Lakshmi · family of 4',
        products: [
          ['Hospital cash', '₹1,000 a day in hospital, up to 30 days', '₹699'],
          ['Accident cover', '₹5 lakh for accidental death or disability', '₹299'],
          ['Small life cover', '₹2 lakh for the family', '₹449']
        ],
        perYear: 'Per year',
        bundle: 'Family bundle: all three',
        bundlePrice: '₹1,199 a year, about ₹100 a month',
        ask: 'Ask Raksha about it',
        askRaksha: 'Ask Raksha',
        voice: 'Voice help',
        ready: 'Lakshmi is ready to buy',
        confirm: 'Confirm and pay',
        bundleShort: 'Family bundle · ₹1,199',
        read: 'Read aloud to the customer',
        waiting: 'Illness cover starts after 30 days. Existing illnesses such as diabetes are covered after 24 months. Accidents are covered from today.',
        understood: 'Lakshmi has heard and understood the waiting periods.',
        scan: 'Customer scans to pay the insurer directly',
        simulate: 'Simulate payment of ₹1,199',
        paid: 'Paid ✓ Policy sent by SMS',
        policy: 'Policy RK-FM-2612-1177 sent to Lakshmi’s phone in her language. Shopkeeper commission recorded.',
        claim: 'Claim help',
        hospital: 'Admitted 3 days at District Hospital',
        summary: 'Raksha checked the discharge summary (sample)',
        reported: 'Reported',
        papers: 'Papers',
        review: 'Insurer review',
        paidStatus: 'Paid',
        discharge: 'Discharge summary',
        bill: 'Hospital bill',
        bank: 'Bank account',
        checked: 'Checked',
        linked: 'Linked',
        payout: 'Expected payout',
        payoutDetails: '(3 days × ₹1,000) to her bank within 7 working days.',
        claimHelp: 'Raksha says',
        claimReply: 'Everything is in order. You do not need to visit the office.',
        waitingFlag: 'Waiting period applies'
      }
    },
    hi: {
      title: 'भरोसेमंद दुकानदार से परिवार के लिए बीमा',
      lede: 'प्रमाणित दुकानदार अपने नियमित ग्राहकों को अस्पताल कैश और दुर्घटना कवर देते हैं। AI ग्राहक की भाषा में समझाता है और साफ़ बताता है कि क्या कवर नहीं है।',
      notes: { see: 'ग्राहक क्या देखता है', ai: 'AI क्या करता है' },
      tab: 'परिवार',
      tabSub: 'दुकान के काउंटर पर',
      steps: [
        { n: 'काउंटर पर', see: 'दुकानदार के ऐप में उनका प्रमाणपत्र और “परिवार कवर” का विकल्प दिखता है। ग्राहक अपनी भाषा चुनता है।', ai: 'बिक्री शुरू होने से पहले दुकानदार का प्रमाणपत्र वैध है या नहीं, यह जाँचता है।' },
        { n: 'कवर चुनें', see: 'तीन आसान योजनाएँ और लगभग ₹100 प्रति माह का परिवार पैकेज।', ai: 'चार लोगों के परिवार को पैकेज सुझाता है; पूछे बिना जीवन बीमा नहीं सुझाता।' },
        { n: 'रक्षा से पूछें', see: 'ग्राहक माइक या सवाल पर टैप करता है और अपनी भाषा में जवाब सुनता है।', ai: 'अंग्रेज़ी, हिंदी या कन्नड़ में जवाब देता है और प्रतीक्षा अवधि व अपवाद स्पष्ट बताता है।' },
        { n: 'सहमति और भुगतान', see: 'ग्राहक जानकारी समझकर दुकान का UPI QR स्कैन करता है। प्रीमियम सीधे बीमा कंपनी को जाता है।', ai: 'सहमति से पहले मुख्य अपवाद एक बार फिर पढ़कर सुनाता है।' },
        { n: 'क्लेम में मदद', see: 'बाद में अस्पताल में भर्ती होने पर ऐप ज़रूरी दस्तावेज़ बताता है और क्लेम की स्थिति दिखाता है।', ai: 'डिस्चार्ज सारांश को पॉलिसी से मिलाकर, जमा करने से पहले छूटे दस्तावेज़ बताता है।' }
      ],
      pilot: { h: 'पायलट: 100 प्रमाणित दुकानदार', target: 'लक्ष्य', targetValue: '10 / दुकानदार', kill: 'न्यूनतम सीमा', killValue: '3 / दुकानदार', p: '60 दिनों में हर दुकानदार औसतन कम से कम 10 पॉलिसियाँ बेचे तो पायलट सफल है।' },
      nav: { back: 'वापस', next: 'अगला चरण', nextTrack: 'अगला ट्रैक', restart: 'फिर से शुरू करें' },
      disclaimer: 'यह एक डेमो है। वास्तविक API कुंजी न होने पर सिमुलेशन मोड स्पष्ट रूप से दिखाया जाता है।',
      phone: {
        cert: 'प्रमाणित बीमा विक्रेता · Paytm Insurance Broking · मार्च 2028 तक वैध',
        newCover: 'नया परिवार कवर',
        customer: 'ग्राहक: लक्ष्मी, 2023 से नियमित (नमूना)',
        language: 'ग्राहक की भाषा',
        start: 'शुरू करें',
        choose: 'कवर चुनें',
        forFamily: 'लक्ष्मी के लिए · 4 लोगों का परिवार',
        products: [
          ['अस्पताल कैश', 'अस्पताल में हर दिन ₹1,000, साल में 30 दिन तक', '₹699'],
          ['दुर्घटना कवर', 'दुर्घटना में मृत्यु या विकलांगता पर ₹5 लाख', '₹299'],
          ['छोटा जीवन कवर', 'परिवार के लिए ₹2 लाख', '₹449']
        ],
        perYear: 'हर साल',
        bundle: 'परिवार पैकेज: तीनों कवर',
        bundlePrice: '₹1,199 सालाना, लगभग ₹100 प्रति माह',
        ask: 'रक्षा से पूछें',
        askRaksha: 'रक्षा से पूछें',
        voice: 'आवाज़ में मदद',
        ready: 'लक्ष्मी खरीदने के लिए तैयार हैं',
        confirm: 'सहमति और भुगतान',
        bundleShort: 'परिवार पैकेज · ₹1,199',
        read: 'ग्राहक को पढ़कर सुनाएँ',
        waiting: 'बीमारी का कवर 30 दिन बाद शुरू होगा। डायबिटीज़ जैसी पुरानी बीमारी 24 महीने बाद कवर होगी। दुर्घटना आज से कवर है।',
        understood: 'लक्ष्मी ने प्रतीक्षा अवधि समझ ली है।',
        scan: 'बीमा कंपनी को सीधे भुगतान करने के लिए ग्राहक स्कैन करें',
        simulate: '₹1,199 का डेमो भुगतान करें',
        paid: 'भुगतान हुआ ✓ पॉलिसी SMS से भेजी गई',
        policy: 'पॉलिसी RK-FM-2612-1177 लक्ष्मी के फ़ोन पर उनकी भाषा में भेजी गई।',
        claim: 'क्लेम में मदद',
        hospital: 'ज़िला अस्पताल में 3 दिन भर्ती',
        summary: 'रक्षा ने डिस्चार्ज सारांश जाँचा (नमूना)',
        reported: 'सूचित',
        papers: 'दस्तावेज़',
        review: 'बीमा कंपनी की जाँच',
        paidStatus: 'भुगतान',
        discharge: 'डिस्चार्ज सारांश',
        bill: 'अस्पताल का बिल',
        bank: 'बैंक खाता',
        checked: 'जाँचा गया',
        linked: 'जुड़ा हुआ',
        payout: 'अनुमानित भुगतान',
        payoutDetails: '(3 दिन × ₹1,000), 7 कामकाजी दिनों में।',
        claimHelp: 'रक्षा कहती है',
        claimReply: 'सब कुछ ठीक है। आपको दफ़्तर जाने की ज़रूरत नहीं है।',
        waitingFlag: 'प्रतीक्षा अवधि लागू'
      }
    },
    kn: {
      title: 'ನಂಬಿಕೆಯ ಅಂಗಡಿಯವರಿಂದ ಕುಟುಂಬ ವಿಮೆ',
      lede: 'ಪ್ರಮಾಣಿತ ಅಂಗಡಿಯವರು ತಮ್ಮ ನಿಯಮಿತ ಗ್ರಾಹಕರಿಗೆ ಆಸ್ಪತ್ರೆ ನಗದು ಮತ್ತು ಅಪಘಾತ ವಿಮೆ ನೀಡುತ್ತಾರೆ. AI ಗ್ರಾಹಕರ ಭಾಷೆಯಲ್ಲಿ ವಿವರಿಸಿ, ಯಾವುದು ಒಳಗೊಂಡಿಲ್ಲವೋ ಅದನ್ನೂ ಸ್ಪಷ್ಟವಾಗಿ ತಿಳಿಸುತ್ತದೆ.',
      notes: { see: 'ಗ್ರಾಹಕರು ಏನು ನೋಡುತ್ತಾರೆ', ai: 'AI ಏನು ಮಾಡುತ್ತದೆ' },
      tab: 'ಕುಟುಂಬ',
      tabSub: 'ಅಂಗಡಿ ಕೌಂಟರ್‌ನಲ್ಲಿ',
      steps: [
        { n: 'ಕೌಂಟರ್‌ನಲ್ಲಿ', see: 'ಅಂಗಡಿಯವರ ಆ್ಯಪ್‌ನಲ್ಲಿ ಅವರ ಪ್ರಮಾಣಪತ್ರ ಮತ್ತು “ಕುಟುಂಬ ವಿಮೆ” ಆಯ್ಕೆ ಕಾಣುತ್ತದೆ. ಗ್ರಾಹಕರು ತಮ್ಮ ಭಾಷೆ ಆಯ್ಕೆಮಾಡುತ್ತಾರೆ.', ai: 'ಮಾರಾಟ ಪ್ರಕ್ರಿಯೆ ಆರಂಭಿಸುವ ಮೊದಲು ಅಂಗಡಿಯವರ ಪ್ರಮಾಣಪತ್ರ ಮಾನ್ಯವಾಗಿದೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸುತ್ತದೆ.' },
        { n: 'ವಿಮೆಯನ್ನು ಆರಿಸಿ', see: 'ಮೂರು ಸರಳ ವಿಮೆಗಳು ಮತ್ತು ತಿಂಗಳಿಗೆ ಸುಮಾರು ₹100ರ ಕುಟುಂಬ ಪ್ಯಾಕೇಜ್.', ai: 'ನಾಲ್ವರ ಕುಟುಂಬಕ್ಕೆ ಪ್ಯಾಕೇಜ್ ಸೂಚಿಸುತ್ತದೆ; ಕೇಳದಿದ್ದರೆ ಜೀವ ವಿಮೆಯನ್ನು ಒತ್ತಾಯಿಸುವುದಿಲ್ಲ.' },
        { n: 'ರಕ್ಷಾ ಅವರನ್ನು ಕೇಳಿ', see: 'ಗ್ರಾಹಕರು ಮೈಕ್ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ಒತ್ತಿ ತಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಉತ್ತರ ಕೇಳಬಹುದು.', ai: 'ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ ಅಥವಾ ಕನ್ನಡದಲ್ಲಿ ಉತ್ತರಿಸಿ, ಕಾಯುವ ಅವಧಿ ಮತ್ತು ವಿನಾಯಿತಿಗಳನ್ನು ಸ್ಪಷ್ಟಪಡಿಸುತ್ತದೆ.' },
        { n: 'ಒಪ್ಪಿಗೆ ಮತ್ತು ಪಾವತಿ', see: 'ಗ್ರಾಹಕರು ವಿವರವನ್ನು ಒಪ್ಪಿ ಅಂಗಡಿಯ UPI QR ಸ್ಕ್ಯಾನ್ ಮಾಡುತ್ತಾರೆ. ಪ್ರೀಮಿಯಂ ನೇರವಾಗಿ ವಿಮಾ ಸಂಸ್ಥೆಗೆ ಹೋಗುತ್ತದೆ.', ai: 'ಒಪ್ಪಿಗೆ ನೀಡುವ ಮೊದಲು ಮುಖ್ಯ ವಿನಾಯಿತಿಗಳನ್ನು ಮತ್ತೊಮ್ಮೆ ಓದಿ ಹೇಳುತ್ತದೆ.' },
        { n: 'ಕ್ಲೇಮ್ ಸಹಾಯ', see: 'ನಂತರ ಆಸ್ಪತ್ರೆ ದಾಖಲಾತಿಯಾದಾಗ, ಆ್ಯಪ್ ಬೇಕಾದ ದಾಖಲೆಗಳನ್ನು ತಿಳಿಸಿ ಕ್ಲೇಮ್ ಸ್ಥಿತಿಯನ್ನು ತೋರಿಸುತ್ತದೆ.', ai: 'ಡಿಸ್ಚಾರ್ಜ್ ಸಾರಾಂಶವನ್ನು ಪಾಲಿಸಿಗೆ ಹೋಲಿಸಿ, ಸಲ್ಲಿಸುವ ಮೊದಲು ಬಾಕಿ ದಾಖಲೆಗಳನ್ನು ತಿಳಿಸುತ್ತದೆ.' }
      ],
      pilot: { h: 'ಪೈಲಟ್: 100 ಪ್ರಮಾಣಿತ ಅಂಗಡಿಯವರು', target: 'ಗುರಿ', targetValue: '10 / ಅಂಗಡಿ', kill: 'ಕನಿಷ್ಠ ಮಿತಿ', killValue: '3 / ಅಂಗಡಿ', p: '60 ದಿನಗಳಲ್ಲಿ ಪ್ರತಿ ಅಂಗಡಿಯವರು ಸರಾಸರಿ ಕನಿಷ್ಠ 10 ಪಾವತಿಸಿದ ಪಾಲಿಸಿಗಳನ್ನು ಮಾರಿದರೆ ಪೈಲಟ್ ಯಶಸ್ವಿ.' },
      nav: { back: 'ಹಿಂದೆ', next: 'ಮುಂದಿನ ಹಂತ', nextTrack: 'ಮುಂದಿನ ಟ್ರ್ಯಾಕ್', restart: 'ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ' },
      disclaimer: 'ಇದು ಪರಿಕಲ್ಪನೆಯ ಡೆಮೊ. API ಕೀ ಲಭ್ಯವಿಲ್ಲದಿದ್ದಾಗ ಸಿಮ್ಯುಲೇಶನ್ ಮೋಡ್ ತೋರಿಸಲಾಗುತ್ತದೆ.',
      phone: {
        cert: 'ಪ್ರಮಾಣಿತ ವಿಮಾ ಮಾರಾಟಗಾರ · Paytm Insurance Broking · ಮಾರ್ಚ್ 2028ರವರೆಗೆ ಮಾನ್ಯ',
        newCover: 'ಹೊಸ ಕುಟುಂಬ ವಿಮೆ',
        customer: 'ಗ್ರಾಹಕರು: ಲಕ್ಷ್ಮಿ, 2023ರಿಂದ ನಿಯಮಿತ (ಮಾದರಿ)',
        language: 'ಗ್ರಾಹಕರ ಭಾಷೆ',
        start: 'ಪ್ರಾರಂಭಿಸಿ',
        choose: 'ವಿಮೆಯನ್ನು ಆರಿಸಿ',
        forFamily: 'ಲಕ್ಷ್ಮಿಗಾಗಿ · 4 ಜನರ ಕುಟುಂಬ',
        products: [
          ['ಆಸ್ಪತ್ರೆ ನಗದು', 'ಆಸ್ಪತ್ರೆಯಲ್ಲಿರುವ ಪ್ರತಿ ದಿನಕ್ಕೆ ₹1,000, ವರ್ಷಕ್ಕೆ 30 ದಿನಗಳವರೆಗೆ', '₹699'],
          ['ಅಪಘಾತ ವಿಮೆ', 'ಅಪಘಾತ ಮರಣ ಅಥವಾ ಅಂಗವೈಕಲ್ಯಕ್ಕೆ ₹5 ಲಕ್ಷ', '₹299'],
          ['ಸರಳ ಜೀವ ವಿಮೆ', 'ಕುಟುಂಬಕ್ಕೆ ₹2 ಲಕ್ಷ', '₹449']
        ],
        perYear: 'ವರ್ಷಕ್ಕೆ',
        bundle: 'ಕುಟುಂಬ ಪ್ಯಾಕೇಜ್: ಮೂರೂ ವಿಮೆಗಳು',
        bundlePrice: 'ವರ್ಷಕ್ಕೆ ₹1,199, ತಿಂಗಳಿಗೆ ಸುಮಾರು ₹100',
        ask: 'ರಕ್ಷಾ ಅವರನ್ನು ಕೇಳಿ',
        askRaksha: 'ರಕ್ಷಾ ಅವರನ್ನು ಕೇಳಿ',
        voice: 'ಧ್ವನಿ ಸಹಾಯ',
        ready: 'ಲಕ್ಷ್ಮಿ ಖರೀದಿಸಲು ಸಿದ್ಧರಾಗಿದ್ದಾರೆ',
        confirm: 'ಒಪ್ಪಿಗೆ ಮತ್ತು ಪಾವತಿ',
        bundleShort: 'ಕುಟುಂಬ ಪ್ಯಾಕೇಜ್ · ₹1,199',
        read: 'ಗ್ರಾಹಕರಿಗೆ ಓದಿ ತಿಳಿಸಿ',
        waiting: 'ಅನಾರೋಗ್ಯ ವಿಮೆ 30 ದಿನಗಳ ನಂತರ ಆರಂಭವಾಗುತ್ತದೆ. ಮಧುಮೇಹದಂತಹ ಹಿಂದಿನ ಕಾಯಿಲೆಗಳು 24 ತಿಂಗಳ ನಂತರ ಕವರ್ ಆಗುತ್ತವೆ.',
        understood: 'ಲಕ್ಷ್ಮಿ ಕಾಯುವ ಅವಧಿಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದಾರೆ.',
        scan: 'ವಿಮಾ ಸಂಸ್ಥೆಗೆ ನೇರವಾಗಿ ಪಾವತಿಸಲು ಗ್ರಾಹಕರು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ',
        simulate: '₹1,199 ಡೆಮೊ ಪಾವತಿ ಮಾಡಿ',
        paid: 'ಪಾವತಿ ಆಯಿತು ✓ ಪಾಲಿಸಿ SMS ಮೂಲಕ ಕಳುಹಿಸಲಾಗಿದೆ',
        policy: 'ಪಾಲಿಸಿ RK-FM-2612-1177 ಅನ್ನು ಲಕ್ಷ್ಮಿಯವರ ಫೋನ್‌ಗೆ ಅವರ ಭಾಷೆಯಲ್ಲಿ ಕಳುಹಿಸಲಾಗಿದೆ.',
        claim: 'ಕ್ಲೇಮ್ ಸಹಾಯ',
        hospital: 'ಜಿಲ್ಲಾ ಆಸ್ಪತ್ರೆಯಲ್ಲಿ 3 ದಿನ ದಾಖಲು',
        summary: 'ರಕ್ಷಾ ಡಿಸ್ಚಾರ್ಜ್ ಸಾರಾಂಶ ಪರಿಶೀಲಿಸಿದ್ದಾರೆ (ಮಾದರಿ)',
        reported: 'ವರದಿ',
        papers: 'ದಾಖಲೆಗಳು',
        review: 'ವಿಮಾ ಸಂಸ್ಥೆಯ ಪರಿಶೀಲನೆ',
        paidStatus: 'ಪಾವತಿ',
        discharge: 'ಡಿಸ್ಚಾರ್ಜ್ ಸಾರಾಂಶ',
        bill: 'ಆಸ್ಪತ್ರೆಯ ಬಿಲ್',
        bank: 'ಬ್ಯಾಂಕ್ ಖಾತೆ',
        checked: 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ',
        linked: 'ಲಿಂಕ್ ಆಗಿದೆ',
        payout: 'ನಿರೀಕ್ಷಿತ ಪಾವತಿ',
        payoutDetails: '(3 ದಿನ × ₹1,000), 7 ಕೆಲಸದ ದಿನಗಳಲ್ಲಿ.',
        claimHelp: 'ರಕ್ಷಾ ಹೇಳುತ್ತಾರೆ',
        claimReply: 'ಎಲ್ಲವೂ ಸರಿಯಾಗಿದೆ. ನೀವು ಕಚೇರಿಗೆ ಹೋಗುವ ಅಗತ್ಯವಿಲ್ಲ.',
        waitingFlag: 'ಕಾಯುವ ಅವಧಿ ಅನ್ವಯಿಸುತ್ತದೆ'
      }
    }
  };

  function speak(text, lang) {
    try {
      const sp = L[lang]?.sp || 'en-IN';
      const u = new SpeechSynthesisUtterance(text);
      u.lang = sp;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore if speech synthesis unavailable
    }
  }

  return { L, UI, t, familyCopy, speak };
})();
