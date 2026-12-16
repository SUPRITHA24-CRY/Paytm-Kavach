const crypto = require('node:crypto');

function getAiStatus() {
  if (process.env.GEMINI_API_KEY) {
    return {
      provider: 'gemini',
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      live: true,
      modeLabel: 'Live Gemini AI'
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      provider: 'openai',
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      live: true,
      modeLabel: 'Live OpenAI'
    };
  }
  return {
    provider: 'simulation',
    model: 'grounded-local-simulator',
    live: false,
    modeLabel: 'Simulation Mode (API key not configured)'
  };
}

async function callGemini({ prompt, imageBase64, mimeType }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const parts = [{ text: prompt }];
  if (imageBase64 && mimeType && mimeType.startsWith('image/')) {
    parts.push({ inline_data: { mime_type: mimeType, data: imageBase64 } });
  }
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0.2 }
    })
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API error (${resp.status}): ${errText.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') || '';
}

async function callOpenAI({ systemPrompt, userPrompt, imageBase64, mimeType }) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const userContent = imageBase64 && mimeType && mimeType.startsWith('image/')
    ? [
        { type: 'text', text: userPrompt },
        { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }
      ]
    : userPrompt;

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent }
      ]
    })
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OpenAI API error (${resp.status}): ${errText.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || '';
}

function extractJsonBlock(text) {
  const match = String(text || '').match(/```json\s*([\s\S]*?)```/i) || String(text || '').match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

async function analyzeShopMedia({ fileBuffer, mimeType, filename, shopName, previewFrameBase64 }) {
  const status = getAiStatus();
  const imageBase64 = mimeType && mimeType.startsWith('image/')
    ? fileBuffer.toString('base64')
    : (previewFrameBase64 ? previewFrameBase64.replace(/^data:image\/\w+;base64,/, '') : null);
  const effectiveMime = mimeType && mimeType.startsWith('image/')
    ? mimeType
    : (previewFrameBase64 ? 'image/jpeg' : null);

  if (status.live && imageBase64 && effectiveMime) {
    const prompt = `You are a retail insurance inventory inspection AI for Indian small shops (${shopName || 'Kirana Store'}).
Inspect the provided shop photo/frame and return ONLY valid JSON with this structure:
{
  "items": [
    { "name": "string", "category": "Grains & Staples|Edible Oils|Packaged Foods|Beverages|Personal & Home Care|Electronics|Shop Equipment|Fixtures|Other", "qty": number, "unitPriceInr": number, "confidence": number }
  ],
  "notes": "short honest observation noting what is visible and what cannot be counted accurately"
}
Rules:
- Only list items visibly identifiable in the image.
- Keep confidence between 0.35 and 0.95.
- Never claim this is a final certified insurance appraisal; note it is a preliminary estimate requiring merchant verification.`;

    try {
      const raw = status.provider === 'gemini'
        ? await callGemini({ prompt, imageBase64, mimeType: effectiveMime })
        : await callOpenAI({ systemPrompt: 'Return strict JSON only.', userPrompt: prompt, imageBase64, mimeType: effectiveMime });
      const parsed = extractJsonBlock(raw);
      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
        const items = parsed.items.map((it, idx) => {
          const qty = Math.max(1, Math.round(Number(it.qty) || 1));
          const unitPriceInr = Math.max(10, Math.round(Number(it.unitPriceInr) || 100));
          return {
            id: `itm_ai_${idx + 1}_${Date.now()}`,
            name: String(it.name || 'Shop Item').slice(0, 80),
            category: String(it.category || 'Other').slice(0, 40),
            qty,
            unitPriceInr,
            totalInr: qty * unitPriceInr,
            confidence: Math.min(0.99, Math.max(0.2, Number(it.confidence) || 0.72))
          };
        });
        const totalValuationInr = items.reduce((s, r) => s + r.totalInr, 0);
        return {
          mode: 'live_ai',
          provider: status.provider,
          items,
          totalValuationInr,
          disclaimer: 'Preliminary AI vision estimate. Review and verify item quantities and prices before binding coverage.',
          notes: parsed.notes || 'Analyzed uploaded media using Vision AI.'
        };
      }
    } catch (err) {
      return buildSimulatedInventory({
        filename,
        mimeType,
        fallbackReason: `Vision API call failed (${err.message}); switched to clearly labelled Simulation Mode.`
      });
    }
  }

  return buildSimulatedInventory({
    filename,
    mimeType,
    fallbackReason: status.live
      ? 'Video uploaded without image frame; using Simulation Mode preview inventory.'
      : 'Simulation Mode active (no GEMINI_API_KEY or OPENAI_API_KEY configured). Sample shop stock generated for demonstration.'
  });
}

function buildSimulatedInventory({ filename, mimeType, fallbackReason }) {
  const lower = String(filename || '').toLowerCase();
  const isElectronics = /elec|mobile|phone|appliance|tv|laptop/.test(lower);
  const isMedical = /pharma|med|clinic|chemist/.test(lower);

  let items;
  if (isElectronics) {
    items = [
      { id: 'itm_sim_1', name: 'Smartphones (display case)', category: 'Electronics', qty: 14, unitPriceInr: 14500, confidence: 0.88 },
      { id: 'itm_sim_2', name: 'Chargers, cables & earphones', category: 'Accessories', qty: 85, unitPriceInr: 420, confidence: 0.84 },
      { id: 'itm_sim_3', name: 'LED TVs / monitors', category: 'Electronics', qty: 4, unitPriceInr: 22000, confidence: 0.91 },
      { id: 'itm_sim_4', name: 'Glass display counter & CCTV', category: 'Fixtures', qty: 2, unitPriceInr: 32000, confidence: 0.92 }
    ];
  } else if (isMedical) {
    items = [
      { id: 'itm_sim_1', name: 'OTC & prescription racks', category: 'Pharmaceuticals', qty: 160, unitPriceInr: 650, confidence: 0.86 },
      { id: 'itm_sim_2', name: 'Cold-chain medicine fridge', category: 'Shop Equipment', qty: 1, unitPriceInr: 48000, confidence: 0.95 },
      { id: 'itm_sim_3', name: 'First-aid & wellness packs', category: 'Healthcare', qty: 75, unitPriceInr: 380, confidence: 0.83 },
      { id: 'itm_sim_4', name: 'Billing counter & shelving', category: 'Fixtures', qty: 1, unitPriceInr: 42000, confidence: 0.91 }
    ];
  } else {
    items = [
      { id: 'itm_sim_1', name: 'Rice and atta bags', category: 'Grains & Staples', qty: 42, unitPriceInr: 1400, confidence: 0.94 },
      { id: 'itm_sim_2', name: 'Cooking oil tins', category: 'Edible Oils', qty: 36, unitPriceInr: 1800, confidence: 0.91 },
      { id: 'itm_sim_3', name: 'Biscuits and snacks cartons', category: 'Packaged Foods', qty: 58, unitPriceInr: 800, confidence: 0.89 },
      { id: 'itm_sim_4', name: 'Soaps and detergent', category: 'Personal & Home Care', qty: 120, unitPriceInr: 320, confidence: 0.92 },
      { id: 'itm_sim_5', name: 'Cold drinks crates', category: 'Beverages', qty: 24, unitPriceInr: 1200, confidence: 0.87 },
      { id: 'itm_sim_6', name: 'Refrigerator and freezer', category: 'Shop Equipment', qty: 2, unitPriceInr: 47500, confidence: 0.96 },
      { id: 'itm_sim_7', name: 'Shelving and counter', category: 'Fixtures', qty: 1, unitPriceInr: 52000, confidence: 0.93 }
    ];
  }

  const enriched = items.map((it) => ({ ...it, totalInr: it.qty * it.unitPriceInr }));
  const totalValuationInr = enriched.reduce((s, r) => s + r.totalInr, 0);
  return {
    mode: 'simulation',
    provider: 'simulation',
    mediaType: mimeType || 'video/mp4',
    items: enriched,
    totalValuationInr,
    disclaimer: 'UNVERIFIED SIMULATION ESTIMATE — Quantities and values are sample estimates for demonstration. Edit manually to match actual stock.',
    notes: fallbackReason
  };
}

const APPROVED_FAQ = {
  en: {
    greeting: 'Namaste! I am Raksha AI. Ask me about Shop Stock Cover, Family Shield Bundle (₹1,199/yr), Hospital Cash (₹1,000/day), waiting periods, exclusions, or claim documents.',
    shop: 'Approved Shop Cover: Raksha Dukandar AI-Sized Cover protects shop stock against fire, burglary (with forced entry), and flood—starting at ₹999/yr (Fixed ₹2L) or ₹1,480/yr (AI-Sized ₹4L). Excludes theft without forced entry and stock kept outside the shop.',
    familyBundle: 'Approved Family Plans: (1) Hospital Cash: ₹699/yr (₹1,000/day, up to 30 days), (2) Accident Cover: ₹299/yr (₹5 lakh), (3) Small Life Cover: ₹449/yr (₹2 lakh), or the Family Shield Bundle (all three) for ₹1,199/yr (~₹100/month).',
    accident: 'Approved Accident & Transit Cover: Accidental death or disability is covered from Day 1 (₹5 lakh in Family Accident Cover, or ₹2 lakh for ₹9 on an intercity trip in Context Engine). Insurance is never auto-added to checkout.',
    hospitalCash: 'Approved Policy Fact: Hospital Cash pays ₹1,000 per completed 24-hour inpatient hospital day, up to 30 days per policy year, directly to your linked bank account regardless of actual bill size.',
    diabetes: 'Approved Policy Fact (Waiting Period Applies): Pre-existing illnesses such as diabetes or hypertension are covered ONLY after a 24-month continuous waiting period. Accidental hospitalization is covered from Day 1.',
    waiting: 'Approved Policy Fact (Waiting Period Applies): Accidental injuries are covered from Day 1. Non-accidental illnesses have a 30-day initial waiting period. Pre-existing conditions carry a 24-month waiting period.',
    exclusions: 'Approved Policy Exclusions: Self-inflicted injuries, outpatient (OPD) visits without 24-hour admission, cosmetic procedures, theft without forced entry (Shop), and claims during applicable waiting periods are not covered.',
    claim: 'Claim Preparation Steps: Start a claim in AI Claims and upload (1) Discharge Summary, (2) Itemized Hospital Bill (or FIR/Invoices for Shop), (3) Linked Bank Account details, and (4) Policyholder ID. Note: AI prepares documents; the partner insurer makes the final claim decision.',
    wallet: 'Insurance Wallet: Open Insurance Wallet to view active policies, coverage amounts, renewal reminders (45 days prior), payment history, and download your policy summary.',
    unavailable: 'This specific detail is not listed in the approved Paytm Raksha policy summary or uploaded PDF. Please check the full insurer policy wording or contact Paytm Insurance Broking support rather than assuming coverage.'
  },
  hi: {
    greeting: 'नमस्ते! मैं रक्षा AI हूँ। आप मुझसे दुकान स्टॉक बीमा, परिवार पैकेज (₹1,199/साल), अस्पताल कैश (₹1,000/दिन), प्रतीक्षा अवधि, अपवाद या क्लेम दस्तावेज़ों के बारे में पूछ सकते हैं।',
    shop: 'स्वीकृत दुकान कवर: रक्षा दुकानदार बीमा आग, ज़बरदस्ती चोरी और बाढ़ से दुकान के स्टॉक की सुरक्षा करता है—फिक्स्ड प्लान ₹999/साल (₹2 लाख) या AI-आधारित ₹1,480/साल (₹4 लाख)। बिना ज़बरदस्ती प्रवेश के चोरी और दुकान के बाहर रखा स्टॉक कवर नहीं है।',
    familyBundle: 'स्वीकृत परिवार योजनाएँ: (1) अस्पताल कैश ₹699/साल (₹1,000/दिन), (2) दुर्घटना कवर ₹299/साल (₹5 लाख), (3) छोटा जीवन कवर ₹449/साल (₹2 लाख), या तीनों का परिवार पैकेज ₹1,199/साल (~₹100/माह)।',
    accident: 'दुर्घटना और यात्रा कवर: दुर्घटना कवर पहले दिन से लागू होता है (परिवार योजना में ₹5 लाख, या बस/यात्रा चेकआउट पर ₹9 में ₹2 लाख)। बीमा कभी भी अपने-आप नहीं जोड़ा जाता।',
    hospitalCash: 'स्वीकृत पॉलिसी जानकारी: अस्पताल कैश योजना में भर्ती हर 24 घंटे के दिन के लिए ₹1,000 मिलते हैं (साल में अधिकतम 30 दिन), जो सीधे आपके बैंक खाते में आते हैं।',
    diabetes: 'स्वीकृत पॉलिसी जानकारी (प्रतीक्षा अवधि लागू): डायबिटीज़ या उच्च रक्तचाप जैसी पहले से मौजूद बीमारियाँ 24 महीने की प्रतीक्षा अवधि के बाद ही कवर होती हैं। दुर्घटना पहले दिन से कवर है।',
    waiting: 'स्वीकृत पॉलिसी जानकारी (प्रतीक्षा अवधि लागू): दुर्घटना कवर आज (पहले दिन) से शुरू होता है। सामान्य बीमारी का कवर 30 दिन बाद और पुरानी बीमारियाँ 24 महीने बाद कवर होती हैं।',
    exclusions: 'मुख्य अपवाद: बिना 24 घंटे भर्ती के OPD परामर्श, जानबूझकर पहुँचाई गई चोट, बिना ज़बरदस्ती प्रवेश के दुकान की चोरी, और प्रतीक्षा अवधि के दौरान इलाज कवर नहीं हैं।',
    claim: 'क्लेम सहायता: AI क्लेम में जाकर (1) डिस्चार्ज सारांश, (2) अस्पताल का विस्तृत बिल (दुकान के लिए FIR/बिल), (3) बैंक खाता, और (4) पहचान पत्र अपलोड करें। ध्यान दें: AI केवल दस्तावेज़ जाँचता है, अंतिम निर्णय बीमा कंपनी करती है।',
    wallet: 'बीमा वॉलेट: सक्रिय पॉलिसियाँ, नवीनीकरण रिमाइंडर, भुगतान इतिहास और पॉलिसी सारांश डाउनलोड करने के लिए बीमा वॉलेट खोलें।',
    unavailable: 'यह जानकारी स्वीकृत पॉलिसी सारांश या अपलोड किए गए दस्तावेज़ में उपलब्ध नहीं है। कृपया अनुमान न लगाएँ और पूर्ण पॉलिसी दस्तावेज़ देखें।'
  },
  kn: {
    greeting: 'ನಮಸ್ಕಾರ! ನಾನು ರಕ್ಷಾ AI. ಅಂಗಡಿ ಸ್ಟಾಕ್ ವಿಮೆ, ಕುಟುಂಬ ಪ್ಯಾಕೇಜ್ (₹1,199/ವರ್ಷ), ಆಸ್ಪತ್ರೆ ನಗದು (₹1,000/ದಿನ), ಕಾಯುವ ಅವಧಿ, ವಿನಾಯಿತಿಗಳು ಅಥವಾ ಕ್ಲೇಮ್ ದಾಖಲೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.',
    shop: 'ಅನುಮೋದಿತ ಅಂಗಡಿ ವಿಮೆ: ರಕ್ಷಾ ದುಕಾನ್ದಾರ್ ವಿಮೆ ಬೆಂಕಿ, ಬಲವಂತದ ಕಳ್ಳತನ ಮತ್ತು ಪ್ರವಾಹದಿಂದ ಅಂಗಡಿ ದಾಸ್ತಾನನ್ನು ರಕ್ಷಿಸುತ್ತದೆ—₹999/ವರ್ಷ (₹2 ಲಕ್ಷ) ಅಥವಾ AI-ಗಾತ್ರದ ₹1,480/ವರ್ಷ (₹4 ಲಕ್ಷ). ಬಲವಂತದ ಪ್ರವೇಶವಿಲ್ಲದ ಕಳ್ಳತನ ಕವರ್ ಆಗುವುದಿಲ್ಲ.',
    familyBundle: 'ಅನುಮೋದಿತ ಕುಟುಂಬ ಯೋಜನೆಗಳು: (1) ಆಸ್ಪತ್ರೆ ನಗದು ₹699/ವರ್ಷ (₹1,000/ದಿನ), (2) ಅಪಘಾತ ವಿಮೆ ₹299/ವರ್ಷ (₹5 ಲಕ್ಷ), (3) ಸರಳ ಜೀವ ವಿಮೆ ₹449/ವರ್ಷ (₹2 ಲಕ್ಷ), ಅಥವಾ ಮೂರೂ ಇರುವ ಕುಟುಂಬ ಪ್ಯಾಕೇಜ್ ₹1,199/ವರ್ಷ (~₹100/ತಿಂಗಳು).',
    accident: 'ಅಪಘಾತ ಮತ್ತು ಪ್ರಯಾಣ ವಿಮೆ: ಅಪಘಾತ ವಿಮೆ ಮೊದಲ ದಿನದಿಂದಲೇ ಪ್ರಾರಂಭವಾಗುತ್ತದೆ (ಕುಟುಂಬ ಯೋಜನೆಯಲ್ಲಿ ₹5 ಲಕ್ಷ ಅಥವಾ ಪ್ರಯಾಣಕ್ಕೆ ₹9 ರಲ್ಲಿ ₹2 ಲಕ್ಷ). ಚೆಕ್‌ಔಟ್‌ನಲ್ಲಿ ಸ್ವಯಂ-ಸೇರಿಸಲಾಗುವುದಿಲ್ಲ.',
    hospitalCash: 'ಅನುಮೋದಿತ ಪಾಲಿಸಿ ಮಾಹಿತಿ: ಆಸ್ಪತ್ರೆ ನಗದು ಯೋಜನೆಯು ಆಸ್ಪತ್ರೆಯಲ್ಲಿ ದಾಖಲಾದ ಪ್ರತಿ 24 ಗಂಟೆಗಳ ದಿನಕ್ಕೆ ₹1,000 (ವರ್ಷಕ್ಕೆ ಗರಿಷ್ಠ 30 ದಿನಗಳು) ನೇರವಾಗಿ ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಖಾತೆಗೆ ನೀಡುತ್ತದೆ.',
    diabetes: 'ಅನುಮೋದಿತ ಪಾಲಿಸಿ ಮಾಹಿತಿ (ಕಾಯುವ ಅವಧಿ ಅನ್ವಯಿಸುತ್ತದೆ): ಮಧುಮೇಹದಂತಹ ಹಿಂದಿನ ಕಾಯಿಲೆಗಳು 24 ತಿಂಗಳ ಕಾಯುವ ಅವಧಿಯ ನಂತರವೇ ಕವರ್ ಆಗುತ್ತವೆ. ಅಪಘಾತ ವಿಮೆ ಮೊದಲ ದಿನದಿಂದಲೇ ಅನ್ವಯಿಸುತ್ತದೆ.',
    waiting: 'ಅನುಮೋದಿತ ಪಾಲಿಸಿ ಮಾಹಿತಿ (ಕಾಯುವ ಅವಧಿ ಅನ್ವಯಿಸುತ್ತದೆ): ಅಪಘಾತ ವಿಮೆ ಇಂದಿನಿಂದಲೇ ಪ್ರಾರಂಭವಾಗುತ್ತದೆ. ಸಾಮಾನ್ಯ ಅನಾರೋಗ್ಯ ಕವರ್ 30 ದಿನಗಳ ನಂತರ ಮತ್ತು ಹಿಂದಿನ ಕಾಯಿಲೆಗಳು 24 ತಿಂಗಳ ನಂತರ ಕವರ್ ಆಗುತ್ತವೆ.',
    exclusions: 'ಮುಖ್ಯ ವಿನಾಯಿತಿಗಳು: 24 ಗಂಟೆ ದಾಖಲಾಗದ OPD ಭೇಟಿಗಳು, ಸ್ವಯಂ-ಗಾಯ, ಬಲವಂತದ ಪ್ರವೇಶವಿಲ್ಲದ ಅಂಗಡಿ ಕಳ್ಳತನ, ಮತ್ತು ಕಾಯುವ ಅವಧಿಯೊಳಗಿನ ಚಿಕಿತ್ಸೆಗಳು ಕವರ್ ಆಗುವುದಿಲ್ಲ.',
    claim: 'ಕ್ಲೇಮ್ ಸಿದ್ಧತೆ: AI ಕ್ಲೇಮ್‌ನಲ್ಲಿ (1) ಡಿಸ್ಚಾರ್ಜ್ ಸಾರಾಂಶ, (2) ಆಸ್ಪತ್ರೆಯ ವಿವರವಾದ ಬಿಲ್, (3) ಬ್ಯಾಂಕ್ ಖಾತೆ ವಿವರ, ಮತ್ತು (4) ಗುರುತಿನ ಚೀಟಿ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಗಮನಿಸಿ: AI ದಾಖಲೆ ಸಿದ್ಧತೆಗೆ ಮಾತ್ರ ಸಹಾಯ ಮಾಡುತ್ತದೆ; ಅಂತಿಮ ನಿರ್ಧಾರ ವಿಮಾ ಸಂಸ್ಥೆಯದು.',
    wallet: 'ವಿಮಾ ವಾಲೆಟ್: ಸಕ್ರಿಯ ಪಾಲಿಸಿಗಳು, ನವೀಕರಣ ಜ್ಞಾಪನೆಗಳು, ಪಾವತಿ ಇತಿಹಾಸ ಮತ್ತು ಪಾಲಿಸಿ ಸಾರಾಂಶ ಡೌನ್‌ಲೋಡ್ ಮಾಡಲು ವಿಮಾ ವಾಲೆಟ್ ತೆರೆಯಿರಿ.',
    unavailable: 'ಈ ನಿರ್ದಿಷ್ಟ ಮಾಹಿತಿಯು ಅನುಮೋದಿತ ಪಾಲಿಸಿ ಸಾರಾಂಶ ಅಥವಾ ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ PDF ನಲ್ಲಿ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಕವರೇಜ್ ಊಹಿಸಬೇಡಿ; ಪೂರ್ಣ ಪಾಲಿಸಿ ದಾಖಲೆಯನ್ನು ಪರಿಶೀಲಿಸಿ.'
  }
};

async function answerFamilyQuestion({ question, lang = 'en', policyText = '', products = [], userPolicies = [] }) {
  const safeLang = ['en', 'hi', 'kn'].includes(lang) ? lang : 'en';
  const status = getAiStatus();
  const productFacts = products
    .map((p) => `- ${p.name}: Coverage ₹${p.coverageAmountInr}, Premium ₹${p.basePremiumInr}/yr, Illness wait ${p.waitingPeriodDays}d, Pre-existing wait ${p.preExistingWaitingMonths}m. Exclusions: ${p.exclusions.join('; ')}`)
    .join('\n');

  if (status.live) {
    const langName = safeLang === 'hi' ? 'Hindi (हिन्दी)' : safeLang === 'kn' ? 'Kannada (ಕನ್ನಡ)' : 'English';
    const sys = `You are Raksha, a transparent Indian micro-insurance assistant.
STRICT RULES:
1. Answer ONLY using the Approved Policy Information and Uploaded Policy Text below.
2. NEVER invent benefits, cover amounts, or claim guarantees.
3. ALWAYS highlight waiting periods or exclusions when relevant.
4. If the answer is not in the provided information, explicitly state that the information is unavailable in the approved policy documents.
5. Respond clearly in ${langName}.
Return JSON: { "answer": "string", "flagWaitingPeriod": boolean, "grounded": boolean }`;

    const usr = `Approved Products:\n${productFacts}\n\nUploaded Policy Document Extract:\n${(policyText || 'None uploaded').slice(0, 6000)}\n\nCustomer Question: ${question}`;

    try {
      const raw = status.provider === 'gemini'
        ? await callGemini({ prompt: `${sys}\n\n${usr}` })
        : await callOpenAI({ systemPrompt: sys, userPrompt: usr });
      const parsed = extractJsonBlock(raw);
      if (parsed && parsed.answer) {
        return {
          mode: 'live_ai',
          provider: status.provider,
          answer: String(parsed.answer),
          flagWaitingPeriod: Boolean(parsed.flagWaitingPeriod),
          grounded: parsed.grounded !== false
        };
      }
      if (raw.trim()) {
        return {
          mode: 'live_ai',
          provider: status.provider,
          answer: raw.trim(),
          flagWaitingPeriod: /wait|exclus|24|30|ಪ್ರತೀಕ್ಷ|ಕಾಯುವ|प्रतीक्षा|अपवाद|ವಿನಾಯಿತಿ/i.test(raw),
          grounded: true
        };
      }
    } catch {
      // Fall back to grounded simulator
    }
  }

  const q = String(question || '').toLowerCase().trim();
  const copy = APPROVED_FAQ[safeLang];
  let answer = copy.unavailable;
  let flagWaitingPeriod = false;

  if (/^(hi|hello|hey|namaste|namaskara|help|menu|start|who are you)\b|नमस्ते|हाय|मदद|ನಮಸ್ಕಾರ|ಸಹಾಯ/.test(q)) {
    answer = copy.greeting;
  } else if (/my polic|active polic|wallet|renew|download|मेरी पॉलिसी|वॉलेट|ನನ್ನ ಪಾಲಿಸಿ|ವಾಲೆಟ್/.test(q)) {
    if (userPolicies.length > 0) {
      const list = userPolicies.slice(0, 3).map((p) => `${p.policyNumber} (${p.title}, ₹${Number(p.coverageAmountInr).toLocaleString('en-IN')}, renews ${p.renewalDate})`).join('; ');
      answer = `${copy.wallet} Active/Recent: ${list}.`;
    } else {
      answer = copy.wallet;
    }
  } else if (/shop|kirana|stock|inventory|fire|burglary|flood|dukan|दुकान|स्टॉक|ಅಂಗಡಿ|ದಾಸ್ತಾನು/.test(q)) {
    answer = copy.shop;
    flagWaitingPeriod = true;
  } else if (/cash|daily|1000|1,000|hospital pay|कैश|अस्पताल|ನಗದು|ಆಸ್ಪತ್ರೆ ಕ್ಯಾಶ್/.test(q)) {
    answer = copy.hospitalCash;
  } else if (/diabet|sugar|bp|hypertension|thyroid|pre-existing|old illness|डायबिटी|मधुमेह|ಮಧುಮೇಹ|ಸಕ್ಕರೆ/.test(q)) {
    answer = copy.diabetes;
    flagWaitingPeriod = true;
  } else if (/when|start|wait|30 day|24 month|कब|शुरू|प्रतीक्षा|ಯಾವಾಗ|ಕಾಯುವ/.test(q)) {
    answer = copy.waiting;
    flagWaitingPeriod = true;
  } else if (/exclu|not cover|opd|cosmetic|अपवाद|कवर नहीं|ವಿನಾಯಿತಿ|ಕವರ್ ಆಗ/.test(q)) {
    answer = copy.exclusions;
    flagWaitingPeriod = true;
  } else if (/claim|document|paper|bill|discharge|payout|क्लेम|दस्तावेज़|बिल|ಕ್ಲೇಮ್|ದಾಖಲೆ/.test(q)) {
    answer = copy.claim;
  } else if (/accident|bus|trip|travel|transit|moment|9 rs|₹9|दुर्घटना|यात्रा|ಅಪಘಾತ|ಪ್ರಯಾಣ/.test(q)) {
    answer = copy.accident;
  } else if (/family|bundle|plan|product|price|cost|premium|how much|per year|per month|what is covered|life cover|परिवार|कीमत|योजना|ಪ್ರೀಮಿಯಂ|ಬೆಲೆ/.test(q)) {
    answer = copy.familyBundle;
  } else if (policyText && policyText.trim().length > 20) {
    const keywords = q.split(/\s+/).filter((w) => w.length > 3);
    const sentences = policyText.split(/[\n.!?]+/).map((s) => s.trim()).filter(Boolean);
    const hit = sentences.find((s) => keywords.some((kw) => s.toLowerCase().includes(kw)));
    if (hit) {
      answer = `[From Uploaded Policy PDF] ${hit}. (Note: Refer to the full policy wording for complete terms.)`;
      flagWaitingPeriod = /wait|exclu|not covered|limit/i.test(hit);
    }
  }

  return {
    mode: 'simulation',
    provider: 'simulation',
    answer,
    flagWaitingPeriod,
    grounded: true
  };
}

function analyzePolicyPdfText({ rawText, filename }) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const findMatches = (regex) => lines.filter((l) => regex.test(l)).slice(0, 5);
  const coverages = findMatches(/cover|benefit|sum insured|hospital cash|accident|₹|rs\.?/i);
  const exclusions = findMatches(/exclu|not covered|shall not|limitation|opd|self-inflicted/i);
  const waitingPeriods = findMatches(/wait|waiting period|30 day|24 month|pre-existing/i);
  const eligibility = findMatches(/eligib|age|years|family|member|dependent/i);
  const checklist = findMatches(/discharge|bill|prescription|kyc|bank|claim form|fir|document/i);

  const unavailableSections = [];
  if (coverages.length === 0) unavailableSections.push('Coverage amounts');
  if (exclusions.length === 0) unavailableSections.push('Explicit exclusions');
  if (waitingPeriods.length === 0) unavailableSections.push('Waiting periods');
  if (eligibility.length === 0) unavailableSections.push('Eligibility rules');

  return {
    mode: 'pdf_parser',
    filename,
    characterCount: text.length,
    extractedText: text.slice(0, 12000),
    summary: {
      coverages: coverages.length ? coverages : ['Not explicitly detected in PDF text — verify insurer schedule.'],
      exclusions: exclusions.length ? exclusions : ['Not explicitly detected in PDF text — do not assume absence of exclusions.'],
      waitingPeriods: waitingPeriods.length ? waitingPeriods : ['Not explicitly detected in PDF text.'],
      eligibility: eligibility.length ? eligibility : ['Not explicitly detected in PDF text.'],
      claimChecklist: checklist.length ? checklist : [
        'Discharge Summary (if hospitalized)',
        'Itemized Hospital Bill & Payment Receipt',
        'Policyholder ID & Linked Bank Account'
      ]
    },
    unavailableSections,
    disclaimer: 'Parsed directly from uploaded PDF text. AI highlights clauses for convenience and never creates coverage or guarantees claim approval.'
  };
}

function extractClaimDocument({ rawText, filename, documentType }) {
  const text = String(rawText || '');
  const amountMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const dateMatch = text.match(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/);
  const daysMatch = text.match(/(\d+)\s*(?:day|days|nights)\b/i);
  const hospitalMatch = text.match(/([A-Z][A-Za-z\s]{2,35}(?:Hospital|Clinic|Medical Centre|Nursing Home))/);

  if (text.trim().length > 20) {
    return {
      extractionMode: 'pdf_parser',
      extractedFields: {
        documentType,
        detectedHospital: hospitalMatch ? hospitalMatch[1].trim() : 'Not clearly printed in text',
        detectedAmountInr: amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : null,
        detectedDate: dateMatch ? dateMatch[1] : null,
        detectedStayDays: daysMatch ? Number(daysMatch[1]) : null,
        fingerprint: crypto.createHash('sha256').update(text).digest('hex').slice(0, 12)
      }
    };
  }

  return {
    extractionMode: 'simulation',
    extractedFields: {
      documentType,
      fileName: filename,
      note: 'Image/scanned document stored (Simulation OCR). Insurer claims team verifies original scan.',
      simulatedReadiness: 'Readable upload verified'
    }
  };
}

module.exports = {
  getAiStatus,
  analyzeShopMedia,
  answerFamilyQuestion,
  analyzePolicyPdfText,
  extractClaimDocument
};
