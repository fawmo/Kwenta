# Kwenta — project context for Gemini Orchestrator

Kwenta is a free, mobile-first Progressive Web App for Filipino small business owners who sell by the pack. Many use a notebook, count leftover stock after closing, or have unreliable internet. The central question is **“Ilang pack ang nabenta ko at magkano ang kinita ko ngayon?”** An owner should be able to answer it without a calculator, an account, or bookkeeping experience.

## Current state and design references

The project is at the interactive mockup stage. Production development has not started. The owner asked to finalize screens before coding. Treat this document as context. When the owner requests implementation, start with the first milestone below. Keep the reference files intact and outside the deployed app.

Open the two HTML previews in a browser. They contain the illustrations, interactions, Filipino and English copy, and sample records. The large files include preview tooling, so inspect them visually before reading the source.

1. [Latest interactive tour](docs/design/kwenta-shop-tour.html) covers onboarding, settings, reports, backup, and the connected store. Use this version where the previews differ. Try **Subukan ang demo** to see sample data or **Magsimula** to start an empty store.
2. [Store, brand system and flows](docs/design/kwenta-tindahan.html) includes **Try Kwenta**, **Brand & UI**, and **Flow**. Compare **Quick sales** and **Count only** under Flow. Use this for the core selling and closing interactions.

The controls outside the phone are for design review only. The demos simulate storage, reports, backup and restore. Keep sample records, preview controls, host APIs and mock data generators out of real shops. The owner has not selected a framework or approved every implementation detail.

## Product direction

- Keep the MVP free. Default to a single shop on one device with no registration. Defer cloud sync, subscriptions, staff accounts, and multi-branch features.
- Make Filipino the default and offer English from the welcome screen and settings. Use plain language and familiar terms. Show Philippine pesos (₱) and group business days in Asia/Manila.
- Support both ways of recording sales on the same day. Owners can tap while selling, count remaining packs at closing, or combine both. Never require them to choose a permanent mode.
- Prioritize readable totals, obvious actions, large touch targets, and easy correction. Distinguish **Benta** (sales) from **Kita** (profit) and **Lugi** (loss). Show estimated profit while the day is open.

## Navigation and screens

Keep three bottom tabs. Settings opens from the header. Reports open from Talaan and the completed day.

| Screen | Expected behavior |
| --- | --- |
| Welcome and onboarding | Choose Filipino or English. Offer setup, demo, and restore. Setup asks for shop name, then first product, then review. Show profit or loss per pack as the owner enters costs. Start with zero sales and zero expenses. |
| Ngayon / Today | Show estimated profit, date, sales total, and packs sold. Tap +1 to record one pack. Tap a product for a larger quantity. Show remaining stock, undo, expense entry, and the closing count. Offer grid and list views. |
| Paninda / Products | Add products with name, recognizable illustration, cost per pack, selling price per pack, and opening quantity. Show stock and allow restocking. Prevent selling more than available. |
| Talaan / Records | Show sales and expenses with filters, corrections, daily breakdown, and reports. Expense examples include transport and packaging. |
| Closing count | Show expected and actual remaining quantities per product. Allow extra stock and spoiled packs. Preview previously logged sales and additional inferred sales separately. Confirm before saving. Carry remaining stock forward. Allow reopening to correct a count. |
| Settings | Edit shop name, language, device/light/dark appearance, standard/large text, backup and restore, and short help topics. |
| Reports | Use the tour’s 1-day, 7-day and 30-day ranges with previous/next navigation. Show profit, packs sold, sales, cost of sold packs, spoilage, expenses, profit trend and best sellers by quantity. Show empty states and CSV export. |
| Backup | Distinguish local saving from a separate backup file. Show last backup and later changes. Let the owner create a copy, inspect a file before restoring, compare shop and stock, confirm replacement, and undo a restore. Explain that CSV is for spreadsheets. |

## Design details

Preserve the Kwenta tally mark, wordmark, illustrated sari-sari store, and colorful snack packs. Reuse the artwork in the references. Aim for a warm neighborhood shop with the most important peso amount easy to find at a glance.

- Use Hanken Grotesk with a system fallback. Bundle fonts and illustrations for offline use.
- Light palette from the tour uses pine `#074C3A`, leaf `#07573F`, mango `#FFD164`, paper `#FFFEFC`, ink `#162F29`, and pale panels `#F3F6F0`. Follow the tour for dark colors.
- Reserve mango for high-frequency actions such as +1. Pair icons with labels and never rely on color alone for warnings or losses.
- Target at least 44 × 44 CSS pixels for touch controls, 16px editable text, legible numbers, visible keyboard focus, and screen-reader labels. Check 320px, 360px and 390px widths with larger text in both languages. Use the available viewport in the real app.

## Calculation contract

Store money as integer centavos and pack counts as whole numbers. Keep historical selling prices and costs with recorded sales so later price changes cannot rewrite yesterday’s results. The initial model assumes a single regular price and unit cost per product during a business day. Ask about discounts or changing costs before extending that model.

For each product on a business day, compute the following. Count each restock or spoiled pack once, including any entered at closing.

~~~text
available        = opening packs + total restocked − spoiled packs
expected left    = available − already logged sales in packs
additional sales = expected left − actual packs left
total packs sold = logged packs + additional sales
next opening     = actual packs left
~~~

If actual remaining stock exceeds expected stock, ask the owner to check restocking, earlier entries, and the count. Never silently create negative sales. On review, explain that unaccounted stock is assumed sold at the regular price. A reopened close replaces its prior adjustment. Repeating confirmation must never duplicate sales.

~~~text
sales             = sum of sold quantities × corresponding selling prices
cost of goods sold = sum of sold quantities × corresponding unit costs
spoilage cost     = sum of spoiled quantities × corresponding unit costs
profit            = sales − cost of goods sold − spoilage cost − other expenses
~~~

Unsold stock stays in inventory. Avoid counting product costs again as an expense. Profit and cash on hand are different figures.

### Acceptance examples

| Scenario | Expected result |
| --- | --- |
| Start with 50 packs, log 12, count 20 left | Infer 18 more and show 30 sold in total. Confirm twice and still show 30. |
| Start with 50, log none, count 20 left | Show the same 30 sold. |
| Start with 50, add 10, lose 2 to spoilage, log 12, count 20 left | Infer 26 more, show 38 sold and carry 20 forward. At ₱25 price, ₱15 cost and ₱60 expenses, show ₱950 sales and ₱290 profit. |
| Start with 50, log 12, count 40 left without restocking | Flag a discrepancy of 2 packs. Preserve entries until corrected. |
| Demo shop | Banana chips 24 × ₱25 at ₱15 cost, chicharon 10 × ₱35 at ₱20 cost, polvoron 20 × ₱15 at ₱9 cost. Expect 54 packs, ₱1,250 sales, ₱740 cost, ₱60 transport and ₱450 profit. |

## Recommended implementation approach

These are engineering recommendations. The owner has not mandated a stack. A reasonable starting point is TypeScript, Vite, React, IndexedDB via Dexie, and a PWA manifest and service worker. Keep calculation functions separate from UI and persistence. Avoid a required backend or paid services for the MVP.

- Cache the app shell, icons, fonts, illustrations and core routes after the first successful online load. Let the owner know when offline use is ready. Test reopening without a connection. Keep business records in IndexedDB, separate from cached app files.
- Model shop preferences, products, stock movements, sales, expenses, daily closing counts, and backup metadata. Use stable IDs and transactional writes. Persist each confirmed entry before showing success. A failed write should leave input available for retry.
- Use a versioned, restorable `.kwenta` file containing shop data and records. Validate schema, values and references before modifying local data. Preserve the prior state for undo and make replacement atomic. Corrupted or incompatible files must leave the shop untouched.
- Explain that clearing browser data or losing the phone may erase local records. Encourage storing a copy elsewhere. Track when a backup was generated without claiming the owner saved it elsewhere. Export reports separately as CSV.
- Test day boundaries, app updates, storage failures, negative margins, no sales, undo, repeat close, restore and offline reload. Verify backup round trips against the original totals and inventory.

## Build sequence once authorized

1. Open both mockups and identify any material gaps. Summarize the architecture and the first end-to-end flow. Preserve this document and the reference previews when scaffolding.
2. Implement the calculation tests, durable local storage, reusable design components, and offline foundation. Connect onboarding → first product → quick sale → expense → closing count → next day. Verify records survive an offline reload.
3. Complete inventory, corrections, settings, bilingual copy, reports, backup, restore and CSV. Test the acceptance examples above with both sale-entry methods.
4. Review on small Android screens and desktop, test install and offline restart on target browsers, and compare the UI against the references. Report what works, what was tested, and any unresolved decisions.

Prioritize a trustworthy daily total and recoverable records. If a design detail conflicts with either, flag it and propose a concrete correction.
