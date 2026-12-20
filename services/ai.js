const crypto = require('node:crypto');

function getAiStatus() {
  if (process.env.GEMINI_API_KEY) {
    return {
      provider: 'gemini',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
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

// Calls Gemini generateContent. The key goes in the x-goog-api-key header, never
// in the URL. If the configured model is not found (404), it retries once with
// Google's "gemini-flash-latest" alias. Returns the text plus the model version
// Gemini reports it actually used. `json: true` asks Gemini for strict JSON.
const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 30000;

async function callGeminiDetailed({ prompt, imageBase64, mimeType, images = [], json = false }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const configured = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const parts = [{ text: prompt }];
  if (imageBase64 && mimeType && mimeType.startsWith('image/')) {
    parts.push({ inline_data: { mime_type: mimeType, data: imageBase64 } });
  }
  images.forEach((img) => parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } }));
  const generationConfig = { temperature: 0.2 };
  if (json) generationConfig.responseMimeType = 'application/json';

  // One 30-second budget for the whole call (including the fallback), so a slow
  // or stuck request turns into a visible error instead of a hanging screen.
  const deadline = Date.now() + AI_TIMEOUT_MS;
  const attempt = async (model) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`Gemini did not answer within ${AI_TIMEOUT_MS / 1000} seconds.`);
    try {
      return await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({ contents: [{ parts }], generationConfig }),
          signal: AbortSignal.timeout(remaining)
        }
      );
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new Error(`Gemini (${model}) did not answer within ${AI_TIMEOUT_MS / 1000} seconds.`);
      }
      throw err;
    }
  };

  let model = configured;
  let resp = await attempt(model);
  if (resp.status === 404 && model !== 'gemini-flash-latest' && deadline - Date.now() > 5000) {
    model = 'gemini-flash-latest';
    resp = await attempt(model);
  }
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API error (${resp.status}): ${errText.slice(0, 200)}`);
  }
  const data = await resp.json();
  const finish = data?.candidates?.[0]?.finishReason;
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n') || '';
  if (!text && finish) throw new Error(`Gemini returned no text (finishReason: ${finish}).`);
  return { text, model: data?.modelVersion || model };
}

async function callGemini(args) {
  return (await callGeminiDetailed(args)).text;
}

async function callOpenAI({ systemPrompt, userPrompt, imageBase64, mimeType, images = [] }) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const allImages = [...images];
  if (imageBase64 && mimeType && mimeType.startsWith('image/')) allImages.unshift({ mimeType, data: imageBase64 });
  const userContent = allImages.length
    ? [
        { type: 'text', text: userPrompt },
        ...allImages.map((img) => ({ type: 'image_url', image_url: { url: `data:${img.mimeType};base64,${img.data}` } }))
      ]
    : userPrompt;

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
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

const MAX_SCAN_FRAMES = 8;

function stripDataUrl(b64) {
  return String(b64 || '').replace(/^data:image\/\w+;base64,/, '');
}

// Collects the images the vision model will see: up to 8 uploaded photos, or up
// to 8 frames the browser extracted from a walkthrough video.
function collectScanImages({ fileBuffer, mimeType, previewFrameBase64, frames, photos = [] }) {
  const photoList = (Array.isArray(photos) ? photos : [])
    .filter((p) => p && p.buffer && p.buffer.length > 0 && String(p.mimeType || '').startsWith('image/'))
    .map((p) => ({ mimeType: p.mimeType, data: p.buffer.toString('base64') }));
  if (photoList.length > 0) return photoList.slice(0, MAX_SCAN_FRAMES);
  if (mimeType && mimeType.startsWith('image/') && fileBuffer && fileBuffer.length > 0) {
    return [{ mimeType, data: fileBuffer.toString('base64') }];
  }
  const list = (Array.isArray(frames) ? frames : [])
    .map(stripDataUrl)
    .filter((f) => f.length > 100);
  if (list.length === 0 && previewFrameBase64) list.push(stripDataUrl(previewFrameBase64));
  return list.slice(0, MAX_SCAN_FRAMES).map((data) => ({ mimeType: 'image/jpeg', data }));
}

function buildScanPrompt({ shopName, imageCount, source = 'video' }) {
  const multi = imageCount > 1;
  const fromVideo = source === 'video';
  const intro = multi
    ? (fromVideo
      ? `You are given ${imageCount} frames taken in order from ONE walkthrough video of the SAME shop.`
      : `You are given ${imageCount} photos of the SAME shop, possibly of different shelves and possibly overlapping.`)
    : 'You are given one image of the shop.';
  return `You are a retail insurance stock-declaration assistant for small Indian shops (${shopName || 'Kirana Store'}).
${intro}
${multi ? 'The same shelf or product can appear in more than one image. Count each physical item ONCE: merge the same product seen in overlapping images into one line, do not add counts across images unless they clearly show different shelves.\n' : ''}Return ONLY valid JSON with this structure:
{
  "items": [
    {
      "name": "string, specific product as seen (brand and pack if readable)",
      "category": "Grains & Staples|Edible Oils|Packaged Foods|Beverages|Personal & Home Care|Pharmaceuticals|Electronics|Accessories|Shop Equipment|Fixtures|Other",
      "qty": number,
      "qtyLow": number,
      "qtyHigh": number,
      "qtyIsExact": boolean,
      "unitPriceInr": number,
      "priceIsEstimate": boolean,
      "confidence": number,
      "seenInFrames": [number],
      "uncertainty": "short reason if the count or price is uncertain, else empty"
    }
  ],
  "notes": "short honest observation: what is visible, what could not be counted, and any shelves that looked blurry or hidden"
}
Rules:
- Only list products you can actually see in the images. Never add products that are typical for this kind of shop but not visible.
- Group identical products into one line.
- qty is your best estimate. qtyLow and qtyHigh give the plausible range. Set qtyIsExact true ONLY if every unit is clearly visible and countable; otherwise false.
- unitPriceInr is the typical Indian retail price of ONE unit (for cartons or sacks, one carton or sack). Set priceIsEstimate true unless a price tag is readable in the image.
- Include shop equipment and fixtures you can see (fridge, freezer, shelving, counter, CCTV) because they are insurable contents.
- confidence is between 0.1 and 0.95 for the line as a whole: lower it when the count is a guess, the item is partly hidden, or the image is blurry.
- seenInFrames lists the 1-based image numbers the item appears in.
- If nothing countable is visible, return {"items": [], "notes": "..."}.
- This is a preliminary declaration aid that the merchant will verify, never a certified appraisal.`;
}

function manualEntryResult({ reason, provider, model, error = true }) {
  return {
    mode: 'manual_entry',
    provider: provider || 'none',
    model: model || null,
    items: [],
    totalValuationInr: 0,
    aiError: error ? reason : null,
    disclaimer: 'The AI scan did not return a stock list. Add your stock items manually below, or try the scan again with a clearer, slower video.',
    notes: reason
  };
}

async function analyzeShopMedia({ fileBuffer, mimeType, filename, shopName, previewFrameBase64, frames, photos = [], forceSample = false }) {
  const status = getAiStatus();
  const images = collectScanImages({ fileBuffer, mimeType, previewFrameBase64, frames, photos });
  const source = photos.length > 0 || String(mimeType || '').startsWith('image/') ? 'photos' : 'video';

  // Without an AI key (or when the sample button is used) the app shows clearly
  // labelled sample stock so it can still be explored offline. With a key, a
  // failed scan NEVER falls back to sample data: the merchant enters stock instead.
  if (forceSample || !status.live) {
    return buildSimulatedInventory({
      filename,
      mimeType,
      fallbackReason: forceSample
        ? 'Sample data, not an AI scan. Upload a real shop photo or video to run the AI.'
        : 'Simulation Mode: no GEMINI_API_KEY or OPENAI_API_KEY is set, so this is sample stock, not an AI scan.'
    });
  }

  if (images.length === 0) {
    return manualEntryResult({
      provider: status.provider,
      reason: 'No image could be read from this upload (the browser could not extract video frames). Upload photos, or add items manually.'
    });
  }

  const prompt = buildScanPrompt({ shopName, imageCount: images.length, source });
  let usedModel = status.model;
  try {
    let raw;
    if (status.provider === 'gemini') {
      const out = await callGeminiDetailed({ prompt, images, json: true });
      raw = out.text;
      usedModel = out.model;
    } else {
      raw = await callOpenAI({ systemPrompt: 'Return strict JSON only.', userPrompt: prompt, images });
    }
    const parsed = extractJsonBlock(raw);
    if (!parsed) {
      return manualEntryResult({
        provider: status.provider,
        model: usedModel,
        reason: `The AI (${usedModel}) replied, but not in the expected format. No sample data was used. Try again, or add items manually.`
      });
    }
    const items = mergeDuplicateItems(normalizeScanItems(parsed.items));
    if (items.length === 0) {
      return manualEntryResult({
        provider: status.provider,
        model: usedModel,
        error: false,
        reason: `The AI (${usedModel}) could not identify countable stock in these images. ${String(parsed.notes || '').slice(0, 200)} Try a slower video with the shelves in focus, or add items manually.`.trim()
      });
    }
    const totalValuationInr = items.reduce((s, r) => s + r.totalInr, 0);
    return {
      mode: 'live_ai',
      provider: status.provider,
      model: usedModel,
      framesAnalyzed: images.length,
      imageSource: source,
      items,
      totalValuationInr,
      disclaimer: 'Preliminary AI estimate. Quantities shown with "~" are estimates with a range, and prices marked "est." are typical prices, not read from tags. Check every line before buying cover.',
      notes: `${status.provider === 'gemini' ? 'Gemini' : 'OpenAI'} model ${usedModel} analysed ${images.length} ${source === 'video' ? 'video frame' : 'photo'}${images.length > 1 ? 's' : ''} in one request. ${String(parsed.notes || '').slice(0, 400)}`.trim()
    };
  } catch (err) {
    return manualEntryResult({
      provider: status.provider,
      model: usedModel,
      reason: `The AI scan failed (${String(err.message || err).slice(0, 160)}). No sample data was used. Try again, or add items manually.`
    });
  }
}

// Turns the model's raw lines into clean rows. A line without a name or a
// quantity is dropped rather than filled with a made-up number.
function normalizeScanItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const stamp = Date.now();
  const out = [];
  rawItems.slice(0, 50).forEach((it, idx) => {
    const name = String(it?.name || '').trim().slice(0, 80);
    const qtyNum = Number(it?.qty);
    if (!name || !Number.isFinite(qtyNum) || qtyNum <= 0) return;
    const qty = Math.max(1, Math.round(qtyNum));
    const priceNum = Number(it.unitPriceInr);
    const priceKnown = Number.isFinite(priceNum) && priceNum > 0;
    const unitPriceInr = priceKnown ? Math.round(priceNum) : 0;
    let qtyLow = Math.round(Number(it.qtyLow));
    let qtyHigh = Math.round(Number(it.qtyHigh));
    if (!Number.isFinite(qtyLow) || qtyLow <= 0 || qtyLow > qty) qtyLow = qty;
    if (!Number.isFinite(qtyHigh) || qtyHigh < qty) qtyHigh = qty;
    const confNum = Number(it.confidence);
    const confidenceReported = Number.isFinite(confNum) && confNum > 0;
    out.push({
      id: `itm_ai_${idx + 1}_${stamp}`,
      name,
      category: String(it.category || 'Other').slice(0, 40),
      qty,
      qtyLow,
      qtyHigh,
      qtyIsExact: it.qtyIsExact === true && qtyLow === qtyHigh,
      unitPriceInr,
      priceIsEstimate: it.priceIsEstimate !== false || !priceKnown,
      priceMissing: !priceKnown,
      totalInr: qty * unitPriceInr,
      // A missing confidence is shown as low, never as certain.
      confidence: confidenceReported ? Math.min(0.95, Math.max(0.05, confNum > 1 ? confNum / 100 : confNum)) : 0.3,
      confidenceReported,
      seenInFrames: Array.isArray(it.seenInFrames) ? it.seenInFrames.slice(0, 8).map(Number).filter(Number.isFinite) : [],
      uncertainty: String(it.uncertainty || '').slice(0, 160),
      source: 'ai'
    });
  });
  return out;
}

// Safety net for duplicates the model did not merge itself: the same product
// name (ignoring case and spacing) seen in several frames is one line. The
// highest count is kept, not the sum, so overlapping frames never double-count.
function mergeDuplicateItems(items) {
  const byKey = new Map();
  items.forEach((it) => {
    const key = it.name.toLowerCase().replace(/[^a-z0-9\u0900-\u0dff]+/g, ' ').trim();
    const prev = byKey.get(key);
    if (!prev) { byKey.set(key, { ...it }); return; }
    const best = it.qty > prev.qty ? it : prev;
    const merged = {
      ...best,
      qtyLow: Math.min(prev.qtyLow, it.qtyLow),
      qtyHigh: Math.max(prev.qtyHigh, it.qtyHigh),
      qtyIsExact: false,
      confidence: Math.min(prev.confidence, it.confidence),
      seenInFrames: [...new Set([...prev.seenInFrames, ...it.seenInFrames])].sort((x, y) => x - y),
      mergedLines: (prev.mergedLines || 1) + 1
    };
    merged.totalInr = merged.qty * merged.unitPriceInr;
    byKey.set(key, merged);
  });
  return [...byKey.values()];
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

  const enriched = items.map((it) => ({ ...it, totalInr: it.qty * it.unitPriceInr, source: 'sample' }));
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
    greeting: 'Namaste! I am Kavach AI. Ask me about Shop Stock Cover, Family Shield Bundle (₹1,199/yr), Hospital Cash (₹1,000/day), waiting periods, exclusions, or claim documents.',
    shop: 'Approved Shop Cover: Kavach Dukandar AI-Sized Cover protects shop stock against fire, burglary (with forced entry), and flood—starting at ₹999/yr (Fixed ₹2L) or ₹1,480/yr (AI-Sized ₹4L). Excludes theft without forced entry and stock kept outside the shop.',
    familyBundle: 'Approved Family Plans: (1) Hospital Cash: ₹699/yr (₹1,000/day, up to 30 days), (2) Accident Cover: ₹299/yr (₹5 lakh), (3) Small Life Cover: ₹449/yr (₹2 lakh), or the Family Shield Bundle (all three) for ₹1,199/yr (~₹100/month).',
    accident: 'Approved Accident & Transit Cover: Accidental death or disability is covered from Day 1 (₹5 lakh in Family Accident Cover, or ₹2 lakh for ₹9 on an intercity trip in Context Engine). Insurance is never auto-added to checkout.',
    hospitalCash: 'Approved Policy Fact: Hospital Cash pays ₹1,000 per completed 24-hour inpatient hospital day, up to 30 days per policy year, directly to your linked bank account regardless of actual bill size.',
    diabetes: 'Approved Policy Fact (Waiting Period Applies): Pre-existing illnesses such as diabetes or hypertension are covered ONLY after a 24-month continuous waiting period. Accidental hospitalization is covered from Day 1.',
    waiting: 'Approved Policy Fact (Waiting Period Applies): Accidental injuries are covered from Day 1. Non-accidental illnesses have a 30-day initial waiting period. Pre-existing conditions carry a 24-month waiting period.',
    exclusions: 'Approved Policy Exclusions: Self-inflicted injuries, outpatient (OPD) visits without 24-hour admission, cosmetic procedures, theft without forced entry (Shop), and claims during applicable waiting periods are not covered.',
    claim: 'Claim Preparation Steps: Start a claim in AI Claims and upload (1) Discharge Summary, (2) Itemized Hospital Bill (or FIR/Invoices for Shop), (3) Linked Bank Account details, and (4) Policyholder ID. Note: AI prepares documents; the partner insurer makes the final claim decision.',
    wallet: 'Insurance Wallet: Open Insurance Wallet to view active policies, coverage amounts, renewal reminders (45 days prior), payment history, and download your policy summary.',
    unavailable: 'This specific detail is not listed in the approved Paytm Kavach policy summary or uploaded PDF. Please check the full insurer policy wording or contact Paytm Insurance Broking support rather than assuming coverage.'
  },
  hi: {
    greeting: 'नमस्ते! मैं कवच AI हूँ। आप मुझसे दुकान स्टॉक बीमा, परिवार पैकेज (₹1,199/साल), अस्पताल कैश (₹1,000/दिन), प्रतीक्षा अवधि, अपवाद या क्लेम दस्तावेज़ों के बारे में पूछ सकते हैं।',
    shop: 'स्वीकृत दुकान कवर: कवच दुकानदार बीमा आग, ज़बरदस्ती चोरी और बाढ़ से दुकान के स्टॉक की सुकवच करता है—फिक्स्ड प्लान ₹999/साल (₹2 लाख) या AI-आधारित ₹1,480/साल (₹4 लाख)। बिना ज़बरदस्ती प्रवेश के चोरी और दुकान के बाहर रखा स्टॉक कवर नहीं है।',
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
    greeting: 'ನಮಸ್ಕಾರ! ನಾನು ಕವಚ AI. ಅಂಗಡಿ ಸ್ಟಾಕ್ ವಿಮೆ, ಕುಟುಂಬ ಪ್ಯಾಕೇಜ್ (₹1,199/ವರ್ಷ), ಆಸ್ಪತ್ರೆ ನಗದು (₹1,000/ದಿನ), ಕಾಯುವ ಅವಧಿ, ವಿನಾಯಿತಿಗಳು ಅಥವಾ ಕ್ಲೇಮ್ ದಾಖಲೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.',
    shop: 'ಅನುಮೋದಿತ ಅಂಗಡಿ ವಿಮೆ: ಕವಚ ದುಕಾನ್ದಾರ್ ವಿಮೆ ಬೆಂಕಿ, ಬಲವಂತದ ಕಳ್ಳತನ ಮತ್ತು ಪ್ರವಾಹದಿಂದ ಅಂಗಡಿ ದಾಸ್ತಾನನ್ನು ರಕ್ಷಿಸುತ್ತದೆ—₹999/ವರ್ಷ (₹2 ಲಕ್ಷ) ಅಥವಾ AI-ಗಾತ್ರದ ₹1,480/ವರ್ಷ (₹4 ಲಕ್ಷ). ಬಲವಂತದ ಪ್ರವೇಶವಿಲ್ಲದ ಕಳ್ಳತನ ಕವರ್ ಆಗುವುದಿಲ್ಲ.',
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
    const sys = `You are Kavach, a transparent Indian micro-insurance assistant.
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
  const checklistPattern = /\b(?:discharge (?:summary|certificate)|(?:hospital|medical) bill|itemi[sz]ed (?:hospital )?bill|prescription|kyc|bank account(?: (?:details|proof))?|claim form|fir|first information report|identity (?:proof|document)|proof of identity|policyholder id|investigation report|lab report|diagnostic report|payment receipt|invoice)\b/i;
  const checklist = lines
    .map((line) => line.replace(/^[\s\u2022*•-]+/, ''))
    .filter((line) => checklistPattern.test(line))
    .slice(0, 8);

  const unavailableSections = [];
  if (coverages.length === 0) unavailableSections.push('Coverage amounts');
  if (exclusions.length === 0) unavailableSections.push('Explicit exclusions');
  if (waitingPeriods.length === 0) unavailableSections.push('Waiting periods');
  if (eligibility.length === 0) unavailableSections.push('Eligibility rules');
  if (checklist.length === 0) unavailableSections.push('Claim documents');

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
      claimChecklist: checklist.length ? checklist : ['No specific claim documents detected in the extracted policy text.']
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

// ---------------------------------------------------------------------------
// Shop claim re-scan: compares post-incident photos with the dated stock list
// the merchant verified when buying cover, and drafts an item-level loss list.
// The AI only drafts; the merchant confirms and the insurer decides.
// ---------------------------------------------------------------------------
const DAMAGE_LEVELS = { destroyed: 100, heavy: 75, partial: 40, minor: 15, none: 0 };

function buildDamagePrompt({ baselineItems, incidentSummary, imageCount }) {
  const baseline = baselineItems.map((it) => ({ id: it.id, name: it.name, category: it.category, qty: it.qty, unitPriceInr: it.unitPriceInr }));
  return `You are a claims-preparation assistant for an Indian shop insurance policy (fire, flood, burglary with forced entry).
You are given ${imageCount} post-incident photo${imageCount > 1 ? 's' : ''} of the shop and the stock list the merchant verified when buying cover (the baseline).
Merchant's description of the incident: "${String(incidentSummary || '').slice(0, 600)}"

Baseline stock list (JSON):
${JSON.stringify(baseline)}

Task: compare the photos with the baseline. For each baseline item you can see evidence about, say how many units still look usable (visible remaining), how many look damaged or missing, and how badly. Also list damaged items you can see that are NOT in the baseline.
Return ONLY valid JSON:
{
  "incidentType": "fire|flood|burglary|other|unclear",
  "items": [
    {
      "baselineItemId": "id from the baseline, or null if not in baseline",
      "name": "string",
      "observation": "damaged|missing|unclear",
      "qtyVisibleRemaining": "number of undamaged units you can see, or null if you cannot tell",
      "qtyDamaged": "number of units that look damaged or missing (the affected quantity)",
      "damageLevel": "destroyed|heavy|partial|minor|none",
      "unitPriceInr": number,
      "confidence": number,
      "evidence": "short phrase on what in the photo shows this"
    }
  ],
  "notes": "one or two sentences, including anything you could not see"
}
Rules:
- Only report damage you can actually see. Do not assume unseen stock is damaged. Do not list baseline items you have no evidence about.
- Use "missing" only when the shelf or place where the item would be is clearly visible and empty; otherwise use "unclear".
- If you cannot count the remaining units, set qtyVisibleRemaining to null rather than guessing.
- confidence is between 0.1 and 0.95; lower it when the item is hard to identify or the damage level is a guess.
- Never decide whether the claim is payable or approve/reject anything. That is the insurer's job.`;
}

function buildLossDraft({ rawItems, baselineItems, sumInsuredInr }) {
  const byId = new Map(baselineItems.map((it) => [it.id, it]));
  const byName = new Map(baselineItems.map((it) => [String(it.name).toLowerCase().trim(), it]));
  const lines = (Array.isArray(rawItems) ? rawItems : []).slice(0, 50).map((raw, idx) => {
    const base = byId.get(raw.baselineItemId) || byName.get(String(raw.name || '').toLowerCase().trim()) || null;
    const level = Object.prototype.hasOwnProperty.call(DAMAGE_LEVELS, raw.damageLevel) ? raw.damageLevel : 'partial';
    const lossSharePct = DAMAGE_LEVELS[level];
    const reportedQty = Math.max(0, Math.round(Number(raw.qtyDamaged) || 0));
    const confNum = Number(raw.confidence);
    // A missing confidence is treated as low, never as certain.
    const confidence = Number.isFinite(confNum) && confNum > 0 ? Math.min(0.95, Math.max(0.05, confNum > 1 ? confNum / 100 : confNum)) : 0.3;
    const observation = ['damaged', 'missing', 'unclear'].includes(raw.observation) ? raw.observation : 'damaged';
    const remNum = raw.qtyVisibleRemaining === null || raw.qtyVisibleRemaining === undefined || raw.qtyVisibleRemaining === '' ? NaN : Number(raw.qtyVisibleRemaining);
    let qtyVisibleRemaining = Number.isFinite(remNum) && remNum >= 0 ? Math.round(remNum) : null;
    const flags = [];
    let qtyDamaged = reportedQty;
    let unitPriceInr;
    if (base) {
      unitPriceInr = Number(base.unitPriceInr) || 0;
      if (reportedQty > Number(base.qty)) {
        flags.push('more_than_baseline');
        qtyDamaged = Number(base.qty);
      }
    } else {
      flags.push('not_in_baseline');
      unitPriceInr = Math.max(0, Math.round(Number(raw.unitPriceInr) || 0));
    }
    if (base && qtyVisibleRemaining !== null && qtyVisibleRemaining > Number(base.qty)) qtyVisibleRemaining = Number(base.qty);
    if (confidence < 0.6) flags.push('low_confidence');
    if (observation === 'unclear') flags.push('unclear_observation');
    if (observation === 'missing') flags.push('reported_missing');
    const lossInr = Math.round(qtyDamaged * unitPriceInr * (lossSharePct / 100));
    return {
      id: `loss_${idx + 1}`,
      baselineItemId: base ? base.id : null,
      name: String(raw.name || base?.name || 'Damaged item').slice(0, 80),
      qtyBefore: base ? Number(base.qty) : null,
      qtyVisibleRemaining,
      qtyDamaged,
      observation,
      needsHumanReview: flags.length > 0,
      damageLevel: level,
      lossSharePct,
      unitPriceInr,
      lossInr,
      confidence,
      evidence: String(raw.evidence || '').slice(0, 160),
      flags,
      // Items missing from the dated stock proof need an invoice before they count.
      countsTowardDraft: Boolean(base)
    };
  }).filter((l) => l.qtyDamaged > 0 && l.lossSharePct > 0);

  const baselineLossInr = lines.filter((l) => l.countsTowardDraft).reduce((s, l) => s + l.lossInr, 0);
  const unbaselinedLossInr = lines.filter((l) => !l.countsTowardDraft).reduce((s, l) => s + l.lossInr, 0);
  const cap = Number(sumInsuredInr) || Infinity;
  return {
    lines,
    draftLossInr: Math.min(baselineLossInr, cap),
    unbaselinedLossInr,
    cappedAtSumInsured: baselineLossInr > cap,
    flaggedCount: lines.filter((l) => l.flags.length).length
  };
}

function simulatedDamage(baselineItems) {
  // Clearly labelled sample used only when no AI key is configured.
  const sorted = [...baselineItems].sort((a, b) => (b.qty * b.unitPriceInr) - (a.qty * a.unitPriceInr));
  const levels = ['heavy', 'destroyed', 'partial'];
  const items = sorted.slice(0, 3).map((it, i) => ({
    baselineItemId: it.id,
    name: it.name,
    qtyDamaged: Math.max(1, Math.round(Number(it.qty) * (i === 1 ? 1 : 0.5))),
    damageLevel: levels[i],
    confidence: 0.7,
    evidence: 'Sample only, no photo analysed'
  }));
  items.push({ baselineItemId: null, name: 'Inverter battery (sample)', qtyDamaged: 1, damageLevel: 'destroyed', unitPriceInr: 9000, confidence: 0.5, evidence: 'Sample only' });
  return { incidentType: 'fire', items, notes: 'Sample damage list for offline exploration.' };
}

async function assessShopDamage({ images = [], baselineItems = [], incidentSummary = '', sumInsuredInr = 0 }) {
  const status = getAiStatus();
  const usable = images.filter((img) => img && img.data && img.data.length > 100).slice(0, 4);

  if (!status.live) {
    const sim = simulatedDamage(baselineItems);
    return {
      mode: 'simulation',
      provider: 'simulation',
      model: status.model,
      incidentType: sim.incidentType,
      imagesAnalyzed: 0,
      ...buildLossDraft({ rawItems: sim.items.map((it) => ({ ...it, qtyVisibleRemaining: null, observation: 'unclear' })), baselineItems, sumInsuredInr }),
      notes: 'Simulation Mode: no GEMINI_API_KEY or OPENAI_API_KEY is set, so this is a sample loss list, not an AI assessment.'
    };
  }

  const failure = (reason) => ({
    mode: 'manual_entry',
    provider: status.provider,
    model: status.model,
    incidentType: 'unclear',
    imagesAnalyzed: usable.length,
    lines: [],
    draftLossInr: 0,
    unbaselinedLossInr: 0,
    cappedAtSumInsured: false,
    flaggedCount: 0,
    notes: reason
  });

  if (!usable.length) return failure('No photo could be read. Upload a clear JPG or PNG of the damage.');

  let usedModel = status.model;
  try {
    const prompt = buildDamagePrompt({ baselineItems, incidentSummary, imageCount: usable.length });
    let raw;
    if (status.provider === 'gemini') {
      const out = await callGeminiDetailed({ prompt, images: usable, json: true });
      raw = out.text;
      usedModel = out.model;
    } else {
      raw = await callOpenAI({ systemPrompt: 'You draft shop insurance loss lists from photos. Return only JSON.', userPrompt: prompt, images: usable });
    }
    const parsed = extractJsonBlock(raw);
    if (!parsed || !Array.isArray(parsed.items)) {
      return failure('The AI could not read damage from these photos. Try clearer photos, or list the damaged items yourself.');
    }
    const draft = buildLossDraft({ rawItems: parsed.items, baselineItems, sumInsuredInr });
    return {
      mode: 'live_ai',
      provider: status.provider,
      model: usedModel,
      incidentType: ['fire', 'flood', 'burglary', 'other'].includes(parsed.incidentType) ? parsed.incidentType : 'unclear',
      imagesAnalyzed: usable.length,
      ...draft,
      notes: `${status.modeLabel} (${usedModel}) compared ${usable.length} photo${usable.length > 1 ? 's' : ''} with the dated stock list. ${String(parsed.notes || '').slice(0, 300)}`.trim()
    };
  } catch (err) {
    return failure(`The AI damage scan failed (${String(err.message || err).slice(0, 160)}). No sample data was used. Try again, or list the damaged items yourself.`);
  }
}

// Explains a policy document in simple words. Grounded: every point must quote
// the document, and points whose quote cannot be found in the text are dropped,
// so the AI cannot add cover that is not written there.
const LANG_NAME = { en: 'English', hi: 'Hindi (Devanagari script)', kn: 'Kannada (Kannada script)' };
function normalizeForMatch(t) {
  return String(t || '').toLowerCase().replace(/[^a-z0-9\u0900-\u0dff₹%]+/g, ' ').trim();
}
async function explainPolicyText({ rawText, lang = 'en' }) {
  const status = getAiStatus();
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!status.live) {
    return { mode: 'not_available', reason: 'Plain-language AI explanation is unavailable because no GEMINI_API_KEY or OPENAI_API_KEY is configured. Extracted clauses above are not a coverage decision.' };
  }
  if (text.length < 80) {
    return { mode: 'not_available', reason: 'Too little text could be read from this file to explain it. A scanned PDF needs to be a text PDF.' };
  }
  const doc = text.slice(0, 30000);
  const prompt = `You explain an Indian insurance policy document to a first-time buyer with little insurance knowledge.
Write in ${LANG_NAME[lang] || LANG_NAME.en}, in short simple sentences (no jargon; if a term is needed, explain it).
Use ONLY the document below. Do not add anything that is not written in it. If something is not stated, say so in "notStated".
Return ONLY valid JSON:
{
  "oneLine": "one sentence: what this policy is for",
  "covered": [{ "point": "simple explanation", "quote": "exact short phrase copied from the document" }],
  "notCovered": [{ "point": "...", "quote": "..." }],
  "waitingPeriods": [{ "point": "...", "quote": "..." }],
  "watchOut": [{ "point": "limits, caps, co-pay or conditions that could reduce a payout", "quote": "..." }],
  "claimSteps": [{ "point": "...", "quote": "..." }],
  "notStated": ["important things a buyer would want to know that the document does not say"]
}
Each "quote" must be copied word for word from the document (5 to 20 words).

DOCUMENT:
"""${doc}"""`;
  let usedModel = status.model;
  try {
    let raw;
    if (status.provider === 'gemini') {
      const out = await callGeminiDetailed({ prompt, json: true });
      raw = out.text;
      usedModel = out.model;
    } else {
      raw = await callOpenAI({ systemPrompt: 'Return strict JSON only.', userPrompt: prompt });
    }
    const parsed = extractJsonBlock(raw);
    if (!parsed) return { mode: 'failed', model: usedModel, reason: 'The AI reply could not be read. The clause finder above still shows the matching lines.' };
    const hay = normalizeForMatch(text);
    let dropped = 0;
    const keep = (list) => (Array.isArray(list) ? list : []).slice(0, 8).map((it) => ({
      point: String(it?.point || '').slice(0, 300),
      quote: String(it?.quote || '').slice(0, 240)
    })).filter((it) => {
      const q = normalizeForMatch(it.quote);
      const ok = it.point && q.length >= 8 && hay.includes(q);
      if (!ok) dropped++;
      return ok;
    });
    return {
      mode: 'live_ai',
      model: usedModel,
      lang,
      oneLine: String(parsed.oneLine || '').slice(0, 300),
      covered: keep(parsed.covered),
      notCovered: keep(parsed.notCovered),
      waitingPeriods: keep(parsed.waitingPeriods),
      watchOut: keep(parsed.watchOut),
      claimSteps: keep(parsed.claimSteps),
      notStated: (Array.isArray(parsed.notStated) ? parsed.notStated : []).slice(0, 6).map((x) => String(x).slice(0, 200)),
      droppedUnverified: dropped,
      disclaimer: 'Simple-words summary by AI. Every point is checked against a quote from your document; points without a matching quote were removed. The policy wording and the insurer decide what is covered.'
    };
  } catch (err) {
    return { mode: 'failed', model: usedModel, reason: `The AI explainer failed (${String(err.message || err).slice(0, 160)}).` };
  }
}

module.exports = {
  explainPolicyText,
  DAMAGE_LEVELS,
  normalizeScanItems,
  mergeDuplicateItems,
  getAiStatus,
  analyzeShopMedia,
  collectScanImages,
  normalizeScanItems,
  answerFamilyQuestion,
  analyzePolicyPdfText,
  extractClaimDocument,
  assessShopDamage,
  buildLossDraft
};
