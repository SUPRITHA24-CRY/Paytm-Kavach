# Pitch-round changes (20 Dec 2026)

Five must-have changes so the shop journey is a working AI prototype, not a mock.

1. **Live AI only, no fake fallback.** With `GEMINI_API_KEY` (or `OPENAI_API_KEY`) set, a failed scan now asks the merchant to enter stock manually. It never shows the sample rice/oil list. The "sample scan" button is hidden when AI is live. Without a key, sample data is still shown, clearly labelled. (`services/ai.js`)
2. **Whole-video scan.** The browser takes 8 frames spread across the video, on the device, and sends them in one AI call. The prompt tells the model to count each item once across frames and give a confidence per item. (`js/shop.js`, `services/ai.js`)
3. **Real Paytm sales cross-check.** The stock value is compared with the shop's monthly Paytm volume (`monthlyVolumeInr`), using a months-of-sales band per shop type (kirana 0.4 to 2.0). The result is shown as within range / lower than expected / needs review. Bands are assumptions to tune. (`assessStockAgainstSales` in `server.js`)
4. **Under-insurance gap in rupees.** Shows what the fixed ₹2 lakh plan versus sized cover would pay on a ₹1 lakh loss. Premium is labelled indicative. (`buildShopCoverageComparison` in `server.js`)
5. **Confirm before paying.** Items under 60% confidence are highlighted. AI-sized cover can't be paid for until the merchant taps "Save & Verify Inventory". Any edit unlocks it again. Stock flagged "needs review" by the sales check is blocked from payment. This is enforced on the server too.

Tests: 16 pass (`npm test`), including 6 new ones for the above.

Demo tip: sign in as `ramesh@kirana.demo`, open `?track=shop`, upload a real 20 to 30 second shelf video, and wait for "Preparing video frames 8/8" before tapping Analyze.

## Part 2 (20 Dec 2026, before the panel)

6. **AI claim re-scan (shop claims).** On a shop claim, upload up to 4 photos of the damage. The AI compares them with the dated stock list behind the policy and drafts an item-level loss list: damage level, loss in rupees, confidence, and flags for items not in the stock proof (need an invoice, not counted), counts above the stock proof (capped) and low confidence. If the AI call fails, the app says so and shows no sample damage. (`assessShopDamage` in `services/ai.js`, `POST /api/claims/:id/damage-scan`, `js/claims.js`)
7. **Ask about this cover, in English, Hindi or Kannada,** on the shop screen, with a Listen button. Answers are grounded on the merchant's own cover and stock list. (`buildShopCoverFacts` in `server.js`, `js/shop.js`)
8. **Pitch mode is the default.** Family, Moment and the presenter phone mock-up are hidden; the dashboard shows one roadmap line. (Later changed: the full view is now the default; open `/?pitch=1` for the shop-only view.)
9. **Demo opens on the gap.** Ramesh now starts with no shop policy and no stock scan, so the home screen shows "Your shop stock is not insured". After buying, it shows the cover and a Start a claim button. Run `npm run reset-demo` to go back to the start before each rehearsal.
10. **Safer purchase.** The sum insured and the stock proof (inventory id, item count, value, fingerprint, date) are set by the server, not the browser. Merchants can only edit or buy against their own stock list.
11. **Motion and polish.** Page-enter animations, the 8 video frames shown as a filmstrip that pulses while the AI scans, stock rows that slide in as they arrive, count-up rupee figures, a pulsing uninsured-stock card, ripple buttons, an animated loss meter on claims. Respects reduced-motion settings.

Tests: 20 pass (`npm test`). Clicked through end to end in Chrome: sign in as Ramesh, upload a video (8 frames), scan, absurd quantity flips to needs review, fix, ask in Kannada, pay, wallet, claim with a fire photo, dashboard shows covered.

**Before the panel:** put `GEMINI_API_KEY=...` in a `.env` file next to `server.js`, then `npm run reset-demo` and `npm start`. Without a key, every AI screen says Simulation Mode.

## Part 3 (20 Dec 2026): real AI inventory scan

12. **Video or up to 8 photos.** Pick one video (8 frames are taken across it on the device) or several photos (shrunk to 1280px on the device). Everything goes to Gemini in **one** request. (`js/shop.js`, `POST /api/shop/analyze-media` now takes up to 8 `media` files)
13. **Honest estimates.** Gemini returns, per product: name, category, qty with a low–high range and an "exact or not" flag, unit price with an "estimate" flag, confidence and the frames it was seen in. Estimated counts show "~" and the range; estimated prices show "est. typical price". A line with no count is dropped; a missing price is left at ₹0 and flagged for the merchant; a missing confidence shows as low. Never filled with made-up numbers. (`normalizeScanItems` in `services/ai.js`)
14. **Duplicates merged.** The prompt tells Gemini to merge the same product across frames; the server also merges same-name lines, keeping the highest count (never the sum).
15. **Real model name shown.** The model Gemini reports it used (`modelVersion`) is stored on the scan and shown as "Live AI result · model …". If the configured model is not found, it retries once with `gemini-flash-latest`.
16. **AI vs manual is always visible.** Each row has a Source badge: Live AI, AI · edited (keeps what the AI said), Manual, or Sample. The server decides this from the stored scan, so the browser cannot label a typed row as AI.
17. **Failure = error + manual entry.** Any AI failure (quota, bad reply, network) shows a red "AI scan did not work" box with the reason and an "Enter stock manually" button. No sample stock is ever shown when a key is set. Saving now needs a quantity and price above zero on every line.
18. **API key safety.** The Gemini key is sent in the `x-goog-api-key` header, not the URL. `.gitignore` and `.env.example` are restored, so `.env` stays out of git.

Tests: 25 pass (`npm test`). Browser run (headless Chrome, Gemini replaced by a test stub): video → 8 frames → 1 request → table with ranges and badges; edit qty → both totals update, row turns "AI · edited"; add a manual row → save & verify; 3 photos → 1 request; forced AI failure → error box, 0 rows, no sample stock, manual entry works.

## Part 4 (20 Dec 2026): Paytm sales check and AI-sized cover maths

19. **Sales check in days of stock.** Monthly Paytm volume (from `data/seed.js`) ÷ 30 = daily sales; stock value ÷ daily sales = days of stock. Compared with a band per shop type (kirana 12–60 days, electronics 18–90, pharmacy 15–75, other 9–75). Shows **Within expected range** or **Needs manual review**, plus every number used. Above the band blocks payment; below the band is flagged but can still be bought. (`assessStockAgainstSales` in `server.js`)
20. **Pricing from the product config.** Fixed plan cover and premium come from `prod_shop_fixed`; the AI-sized rate is `prod_shop_ai` base premium ÷ its reference cover (₹1,480 / ₹4,00,000 = 0.37%). AI cover = stock value rounded up to the next ₹50,000, minimum ₹1,00,000; premium minimum = the fixed plan premium. (`getShopPricingConfig`, `buildShopCoverageComparison`)
21. **Side-by-side table**: estimated stock value, coverage (fixed vs recommended), indicative premium, premium per day, share of stock covered, under-insurance warning, and a ₹1,00,000 example loss with proportional payout bars. Premium is labelled "indicative, subject to insurer approval"; the example is labelled illustrative and not guaranteed.
22. **Live re-pricing.** Editing any quantity or price calls `POST /api/shop/quote` (nothing is saved) and the whole panel and the pay button update within a quarter second, without losing your place in the table.

Tests: 28 pass (`npm test`), including 3 new calculation tests.

## Part 5 (20 Dec 2026): polished shop insurance app

23. **Merchant summary on Home**: merchant name, shop name, monthly Paytm sales, insurance status, estimated stock value (verified or not, sales check status), recommended cover. From `GET /api/dashboard` → `shopInsight`.
24. **Clear recommendation** above the plan table, plus an "Under-insurance gap" row.
25. **Wallet**: status, purchase date and an inventory verification record (verified value, lines/units, stock proof date, scan method, fingerprint, payment mode).
26. **Payment**: Razorpay TEST MODE checkout now allowed by the page's security policy (frame-src); failed or dismissed test payments show a clear message and a "Try again (new order)" button; a payment cannot be verified twice or by another account (409/403). Banner states no real money is collected.
27. **No decorative motion**: page-enter, card fade, row slide, count-up, ripple and pulse animations are off. Loading indicators (scan beam, scanning frames, spinner text) stay.
28. **Mobile**: nav tabs no longer squash; the "not insured" card wraps.

Tests: 29 pass. Browser run: dashboard → scan video → edit → delete row → save & verify → consent → failed payment → retry → success → wallet record → dashboard shows Insured.

## Part 6 (20 Dec 2026): AI-assisted shop claim + Gemini model/timeout

29. **File a Claim from the wallet.** The policy's "File a Claim" button opens AI Claims with that policy selected and the description box focused.
30. **Richer AI comparison.** For each item the AI reports verified qty (from the stock proof), visible remaining qty (blank if it can't tell), affected qty, damage level, confidence and evidence. "Unclear", "missing", low or missing confidence → flagged for human review. Items the AI has no evidence about are not listed.
31. **Editable draft.** Merchant can untick lines, change affected/remaining qty and damage level; loss recalculates live (price always from the stock proof). "Confirm & save claim draft" stores it on the claim (`PUT /api/claims/:id/draft`, owner only, audit-logged). Decision stays `pending_insurer`; nothing is approved or rejected.
32. **Home shows claim status**: latest claim number, status, draft confirmed, draft loss, "Insurer decides".
33. **Gemini default model is `gemini-3.5-flash-lite`** (in `services/ai.js` and `.env.example`), used by both the stock scan and the claim re-scan. **30-second timeout** on every Gemini/OpenAI call (one budget including the fallback); a slow call shows an error and manual entry instead of hanging. Override with `AI_TIMEOUT_MS`.

Tests: 30 pass. Browser run: buy cover → wallet → File a Claim → upload fire photo → draft with flags → edit and untick → save → Home shows the claim.

## Part 7 (20 Dec 2026): next-round features

34. **Brand is "Paytm Kavach"** everywhere on screen (assistant: "Ask Kavach AI"). Code names and the demo password are unchanged.
35. **Full view is the default**; `/?pitch=1` shows the shop-only pitch view.
36. **90-day Soundbox sales history** (deterministic demo ledger in `data/seed.js`, last 30 days = the shop's monthly volume). Chart + KPIs on Home and the shop screen. The stock check now uses the last 30 days of Soundbox payments and raises the upper band by the sales growth (capped at +50%). `GET /api/shop/sales-history`.
37. **Pay daily from Soundbox**: "Daily from Soundbox" option at checkout (shop cover). First day paid now, then ₹/day shown as a schedule in the Wallet. Policy keeps the annual premium. No real money.
38. **Re-scan reminder** on Home: next re-scan date (every 30 days), due early if sales grew ≥10% or the latest verified stock is above the cover.
39. **Policy explainer in simple words** (English, Hindi or Kannada, follows the app language). Every AI point must quote the document; points whose quote isn't in the text are removed and counted. Without an AI key it says so and only the clause finder shows.
40. **Family profile**: add/remove members (name, relation, age, earns). Rule-based suggestions (not AI) by age, with a waiting-period warning for seniors. `GET/POST/DELETE /api/family/members`.
41. **Smart nudges** on Home from the last 7 days of payments, using the same safeguards as the context engine (no medical nudges, opt-outs, cooldown, weekly cap). New product: Phone & Gadget Damage Cover (₹199/yr, up to ₹50,000). Two consent boxes must be ticked before buying. Travel nudges expire after 24 hours. `GET /api/moment/nudges`.
42. **Claim review signals**: score 0–100 from simple rules (claim soon after cover, claimed far above the photo draft, damage on unproven items, unclear photos, near sum insured, damage photo same as the stock photo or reused on another claim). Shown as review priority for the insurer, never a decision.

Skipped: a real insurer sandbox (needs real partner credentials).

Tests: 37 pass. Browser run covered every item above.
