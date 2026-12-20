import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseAndValidateBackup } from '../../domain/backup';
import { computeDaySnapshot } from '../../domain/calculations';
import { KwentaDatabase } from '../database';
import {
  addProduct,
  applyBackupRestore,
  archiveProduct,
  commitClosingCount,
  exitDemoShop,
  exportBackupFile,
  initializeShop,
  loadAppState,
  loadDemoShop,
  recordExpense,
  recordPuhunan,
  recordSale,
  reopenClosingCount,
  restockProduct,
  restoreExpense,
  restorePuhunan,
  restoreSale,
  startNextBusinessDay,
  undoLastRestore,
  updatePreferences,
  updateProduct,
  voidExpense,
  voidPuhunan,
  voidSale
} from '../repository';

const TODAY = '2026-03-15';
const TOMORROW = '2026-03-16';

function snapshotFor(state: Awaited<ReturnType<typeof loadAppState>>, date: string) {
  const day = state.businessDays.find((d) => d.businessDate === date);
  const closing = state.dailyClosings.find((c) => c.businessDate === date);
  return computeDaySnapshot({
    businessDate: date,
    isClosed: day?.status === 'closed',
    products: state.products.filter((p) => p.active),
    stockMovements: state.stockMovements,
    sales: state.sales,
    puhunanEntries: state.puhunanEntries,
    expenses: state.expenses,
    dailyClosing: closing
  });
}

describe('Kwenta IndexedDB repository', () => {
  let testDb: KwentaDatabase;

  beforeEach(() => {
    testDb = new KwentaDatabase(`KwentaTest_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('initializes a shop atomically with opening stock and optional puhunan', async () => {
    const state = await initializeShop(
      {
        shopName: 'Tindahan ni Maria',
        language: 'fil',
        product: {
          name: 'Banana chips',
          artId: 'banana',
          priceCentavos: 2500,
          openingPacks: 50
        },
        initialPuhunanCentavos: 75000,
        businessDate: TODAY
      },
      testDb
    );

    expect(state.preferences?.shopName).toBe('Tindahan ni Maria');
    expect(state.preferences?.onboarded).toBe(true);
    expect(state.preferences?.isDemo).toBe(false);
    expect(state.preferences?.activeBusinessDate).toBe(TODAY);
    expect(state.products).toHaveLength(1);
    expect(state.products[0].name).toBe('Banana chips');
    expect(state.products[0].priceCentavos).toBe(2500);
    expect(state.stockMovements).toHaveLength(1);
    expect(state.stockMovements[0].qty).toBe(50);
    expect(state.puhunanEntries).toHaveLength(1);
    expect(state.puhunanEntries[0].amountCentavos).toBe(75000);
    expect(state.businessDays).toHaveLength(1);
    expect(state.businessDays[0].status).toBe('open');
    expect(state.currentDataHash).toMatch(/^[0-9a-f]{8}$/);

    const updated = await updatePreferences({ shopName: 'Maria Snacks', language: 'en' }, testDb);
    expect(updated.shopName).toBe('Maria Snacks');
    expect(updated.language).toBe('en');
  });

  it('loads demo shop with acceptance figures and exits cleanly', async () => {
    const demo = await loadDemoShop('en', TODAY, testDb);
    expect(demo.preferences?.isDemo).toBe(true);
    expect(demo.preferences?.language).toBe('en');

    const snap = snapshotFor(demo, TODAY);
    expect(snap.totalPacksSold).toBe(54);
    expect(snap.totalSalesCentavos).toBe(125000);
    expect(snap.totalPuhunanCentavos).toBe(74000);
    expect(snap.totalExpensesCentavos).toBe(6000);
    expect(snap.profitCentavos).toBe(45000);

    await exitDemoShop(testDb);
    const cleared = await loadAppState(testDb);
    expect(cleared.preferences).toBeNull();
    expect(cleared.products).toHaveLength(0);
    expect(cleared.currentDataHash).toBe('');
  });

  it('records quick sales and rejects overselling beyond available stock', async () => {
    const init = await initializeShop(
      {
        shopName: 'Kanto Packs',
        language: 'fil',
        product: { name: 'Polvoron', artId: 'sweets', priceCentavos: 1500, openingPacks: 10 },
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;

    const sale1 = await recordSale({ businessDate: TODAY, productId: prodId, qty: 6 }, testDb);
    expect(sale1.qty).toBe(6);
    expect(sale1.unitPriceCentavos).toBe(1500);
    expect(sale1.productNameSnapshot).toBe('Polvoron');

    await expect(
      recordSale({ businessDate: TODAY, productId: prodId, qty: 5 }, testDb)
    ).rejects.toThrow(/Cannot sell 5 pack\(s\): only 4 left/);

    await expect(
      recordSale({ businessDate: TODAY, productId: prodId, qty: 0 }, testDb)
    ).rejects.toThrow(/positive integer/);

    const sale2 = await recordSale({ businessDate: TODAY, productId: prodId, qty: 4 }, testDb);
    expect(sale2.qty).toBe(4);

    const state = await loadAppState(testDb);
    const snap = snapshotFor(state, TODAY);
    expect(snap.totalPacksSold).toBe(10);
    expect(snap.totalRemainingPacks).toBe(0);
  });

  it('voids and restores sales, puhunan, and expenses accurately', async () => {
    const init = await initializeShop(
      {
        shopName: 'Sari-Sari',
        language: 'fil',
        product: { name: 'Chicharon', artId: 'crisps', priceCentavos: 3500, openingPacks: 20 },
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;

    const sale = await recordSale({ businessDate: TODAY, productId: prodId, qty: 4 }, testDb);
    const puhunan = await recordPuhunan(
      { businessDate: TODAY, amountCentavos: 5000, note: 'Puhunan' },
      testDb
    );
    const expense = await recordExpense(
      { businessDate: TODAY, category: 'transport', amountCentavos: 2000, note: 'Tricycle' },
      testDb
    );

    let snap = snapshotFor(await loadAppState(testDb), TODAY);
    expect(snap.totalSalesCentavos).toBe(14000);
    expect(snap.totalPuhunanCentavos).toBe(5000);
    expect(snap.totalExpensesCentavos).toBe(2000);
    expect(snap.profitCentavos).toBe(7000);

    await voidSale(sale.id, testDb);
    await voidPuhunan(puhunan.id, testDb);
    await voidExpense(expense.id, testDb);

    snap = snapshotFor(await loadAppState(testDb), TODAY);
    expect(snap.totalSalesCentavos).toBe(0);
    expect(snap.totalPuhunanCentavos).toBe(0);
    expect(snap.totalExpensesCentavos).toBe(0);
    expect(snap.totalRemainingPacks).toBe(20);

    await restoreSale(sale.id, testDb);
    await restorePuhunan(puhunan.id, testDb);
    await restoreExpense(expense.id, testDb);

    snap = snapshotFor(await loadAppState(testDb), TODAY);
    expect(snap.totalSalesCentavos).toBe(14000);
    expect(snap.totalPuhunanCentavos).toBe(5000);
    expect(snap.totalExpensesCentavos).toBe(2000);
    expect(snap.profitCentavos).toBe(7000);
  });

  it('preserves historical sale price snapshots when editing a product and supports archiving', async () => {
    const init = await initializeShop(
      {
        shopName: 'Snack Corner',
        language: 'en',
        product: { name: 'Banana chips', artId: 'banana', priceCentavos: 2500, openingPacks: 30 },
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;

    const firstSale = await recordSale({ businessDate: TODAY, productId: prodId, qty: 2 }, testDb);
    expect(firstSale.unitPriceCentavos).toBe(2500);

    await updateProduct(
      { id: prodId, name: 'Sweet Banana Chips', artId: 'banana', priceCentavos: 3000 },
      testDb
    );

    const secondSale = await recordSale({ businessDate: TODAY, productId: prodId, qty: 2 }, testDb);
    expect(secondSale.unitPriceCentavos).toBe(3000);
    expect(secondSale.productNameSnapshot).toBe('Sweet Banana Chips');

    const state = await loadAppState(testDb);
    const storedFirst = state.sales.find((s) => s.id === firstSale.id);
    expect(storedFirst?.unitPriceCentavos).toBe(2500);
    expect(storedFirst?.productNameSnapshot).toBe('Banana chips');

    const snap = snapshotFor(state, TODAY);
    expect(snap.totalSalesCentavos).toBe(2 * 2500 + 2 * 3000);

    const added = await addProduct(
      { name: 'Peanuts', artId: 'pack', priceCentavos: 1000, openingPacks: 15, businessDate: TODAY },
      testDb
    );
    expect(added.sortOrder).toBe(1);

    await archiveProduct(added.id, testDb);
    const afterArchive = await loadAppState(testDb);
    expect(afterArchive.products.find((p) => p.id === added.id)?.active).toBe(false);
    await expect(
      recordSale({ businessDate: TODAY, productId: added.id, qty: 1 }, testDb)
    ).rejects.toThrow(/inactive/);
  });

  it('restocks product with optional shop-level puhunan in one transaction', async () => {
    const init = await initializeShop(
      {
        shopName: 'Tindahan',
        language: 'fil',
        product: { name: 'Banana chips', artId: 'banana', priceCentavos: 2500, openingPacks: 20 },
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;

    await restockProduct(
      {
        businessDate: TODAY,
        productId: prodId,
        qty: 15,
        puhunanCentavos: 22500,
        puhunanNote: 'Additional stocks'
      },
      testDb
    );

    const state = await loadAppState(testDb);
    const snap = snapshotFor(state, TODAY);
    expect(snap.products[0].availablePacks).toBe(35);
    expect(snap.totalPuhunanCentavos).toBe(22500);
    expect(state.puhunanEntries[0].note).toBe('Additional stocks');
  });

  it('commits closing count idempotently on repeat confirmation and flags discrepancies', async () => {
    const init = await initializeShop(
      {
        shopName: 'Idempotent Shop',
        language: 'fil',
        product: { name: 'Banana chips', artId: 'banana', priceCentavos: 2500, openingPacks: 50 },
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;

    // Start 50, log 12, count 20 left => infer 18, total 30 sold
    await recordSale({ businessDate: TODAY, productId: prodId, qty: 12 }, testDb);

    // Discrepancy check: counting 40 left when expected is 38 must throw
    await expect(
      commitClosingCount(
        {
          businessDate: TODAY,
          inputs: [{ productId: prodId, actualLeft: 40, closingAdd: 0, closingWaste: 0 }]
        },
        testDb
      )
    ).rejects.toThrow(/actual_exceeds_expected/);

    // First confirmation
    const eval1 = await commitClosingCount(
      {
        businessDate: TODAY,
        inputs: [{ productId: prodId, actualLeft: 20, closingAdd: 0, closingWaste: 0 }]
      },
      testDb
    );
    expect(eval1.loggedPacksSold).toBe(12);
    expect(eval1.inferredPacksSold).toBe(18);
    expect(eval1.totalPacksSold).toBe(30);

    // Repeat confirmation must NOT double-count inferred sales (still 30, never 48)
    const eval2 = await commitClosingCount(
      {
        businessDate: TODAY,
        inputs: [{ productId: prodId, actualLeft: 20, closingAdd: 0, closingWaste: 0 }]
      },
      testDb
    );
    expect(eval2.totalPacksSold).toBe(30);
    expect(eval2.inferredPacksSold).toBe(18);

    const state = await loadAppState(testDb);
    const snap = snapshotFor(state, TODAY);
    expect(snap.isClosed).toBe(true);
    expect(snap.totalPacksSold).toBe(30);
    expect(snap.inferredPacksSold).toBe(18);
    expect(snap.totalSalesCentavos).toBe(30 * 2500);
    expect(state.sales.filter((s) => s.source === 'closing_inferred')).toHaveLength(1);
  });

  it('reopens closing count preserving draft record and replaces adjustments on re-confirm', async () => {
    const init = await initializeShop(
      {
        shopName: 'Reopen Shop',
        language: 'fil',
        product: { name: 'Banana chips', artId: 'banana', priceCentavos: 2500, openingPacks: 50 },
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;
    await recordSale({ businessDate: TODAY, productId: prodId, qty: 12 }, testDb);

    await commitClosingCount(
      {
        businessDate: TODAY,
        inputs: [{ productId: prodId, actualLeft: 20, closingAdd: 10, closingWaste: 2 }]
      },
      testDb
    );

    let snap = snapshotFor(await loadAppState(testDb), TODAY);
    // 50 + 10 - 2 = 58 available; 12 logged => 46 expected; 20 actual => 26 inferred, 38 total sold
    expect(snap.totalPacksSold).toBe(38);
    expect(snap.totalSpoiledPacks).toBe(2);

    await reopenClosingCount(TODAY, testDb);
    const reopenedState = await loadAppState(testDb);
    expect(reopenedState.businessDays.find((d) => d.businessDate === TODAY)?.status).toBe('open');
    // dailyClosings still retained for prefill
    expect(reopenedState.dailyClosings.find((c) => c.businessDate === TODAY)?.rows[0].actualLeft).toBe(20);

    // Re-confirm with corrected count: actualLeft = 25, closingAdd = 10, closingWaste = 1
    await commitClosingCount(
      {
        businessDate: TODAY,
        inputs: [{ productId: prodId, actualLeft: 25, closingAdd: 10, closingWaste: 1 }]
      },
      testDb
    );

    snap = snapshotFor(await loadAppState(testDb), TODAY);
    // 50 + 10 - 1 = 59 available; 12 logged => 47 expected; 25 actual => 22 inferred, 34 total sold
    expect(snap.isClosed).toBe(true);
    expect(snap.totalPacksSold).toBe(34);
    expect(snap.totalSpoiledPacks).toBe(1);
    expect(snap.products[0].actualLeft).toBe(25);
  });

  it('carries over opening stock when starting next business day without duplicating', async () => {
    const init = await initializeShop(
      {
        shopName: 'Carryover Shop',
        language: 'fil',
        product: { name: 'Banana chips', artId: 'banana', priceCentavos: 2500, openingPacks: 50 },
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;
    await recordSale({ businessDate: TODAY, productId: prodId, qty: 12 }, testDb);
    await commitClosingCount(
      {
        businessDate: TODAY,
        inputs: [{ productId: prodId, actualLeft: 20, closingAdd: 0, closingWaste: 0 }]
      },
      testDb
    );

    await startNextBusinessDay({ fromDate: TODAY, toDate: TOMORROW }, testDb);
    // Calling again should NOT duplicate opening movements
    await startNextBusinessDay({ fromDate: TODAY, toDate: TOMORROW }, testDb);

    const state = await loadAppState(testDb);
    expect(state.preferences?.activeBusinessDate).toBe(TOMORROW);
    const tomorrowOpenings = state.stockMovements.filter(
      (m) => m.businessDate === TOMORROW && m.type === 'opening'
    );
    expect(tomorrowOpenings).toHaveLength(1);
    expect(tomorrowOpenings[0].qty).toBe(20);
    expect(tomorrowOpenings[0].source).toBe('carryover');

    const tomorrowSnap = snapshotFor(state, TOMORROW);
    expect(tomorrowSnap.products[0].openingPacks).toBe(20);
    expect(tomorrowSnap.totalPacksSold).toBe(0);
  });

  it('round-trips .kwenta backup, mutate, restore, and undo-restore with exact totals and inventory', async () => {
    const init = await initializeShop(
      {
        shopName: 'Tindahan ni Liza',
        language: 'fil',
        product: { name: 'Banana chips', artId: 'banana', priceCentavos: 2500, openingPacks: 50 },
        initialPuhunanCentavos: 40000,
        businessDate: TODAY
      },
      testDb
    );
    const prodId = init.products[0].id;
    await recordSale({ businessDate: TODAY, productId: prodId, qty: 10 }, testDb);
    await recordExpense(
      { businessDate: TODAY, category: 'packaging', amountCentavos: 3000 },
      testDb
    );

    const beforeBackupState = await loadAppState(testDb);
    const beforeSnap = snapshotFor(beforeBackupState, TODAY);

    // Export backup
    const exported = await exportBackupFile(testDb);
    expect(exported.filename).toBe(`kwenta-tindahan-ni-liza-${TODAY}.kwenta`);
    expect(exported.hash).toBe(beforeBackupState.currentDataHash);

    const parsed = parseAndValidateBackup(exported.content);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Mutate shop after backup
    await updatePreferences({ shopName: 'Changed Name' }, testDb);
    await recordSale({ businessDate: TODAY, productId: prodId, qty: 5 }, testDb);
    const mutatedState = await loadAppState(testDb);
    expect(mutatedState.preferences?.shopName).toBe('Changed Name');
    expect(mutatedState.currentDataHash).not.toBe(exported.hash);
    expect(snapshotFor(mutatedState, TODAY).totalPacksSold).toBe(15);

    // Restore from backup
    const restoredState = await applyBackupRestore(parsed.backup, testDb);
    expect(restoredState.preferences?.shopName).toBe('Tindahan ni Liza');
    expect(restoredState.preferences?.isDemo).toBe(false);
    expect(restoredState.hasUndoRestore).toBe(true);
    expect(restoredState.currentDataHash).toBe(exported.hash);

    const restoredSnap = snapshotFor(restoredState, TODAY);
    expect(restoredSnap.totalPacksSold).toBe(beforeSnap.totalPacksSold);
    expect(restoredSnap.totalSalesCentavos).toBe(beforeSnap.totalSalesCentavos);
    expect(restoredSnap.totalPuhunanCentavos).toBe(beforeSnap.totalPuhunanCentavos);
    expect(restoredSnap.totalExpensesCentavos).toBe(beforeSnap.totalExpensesCentavos);
    expect(restoredSnap.profitCentavos).toBe(beforeSnap.profitCentavos);
    expect(restoredSnap.totalRemainingPacks).toBe(beforeSnap.totalRemainingPacks);

    // Undo restore -> returns to mutated state
    const undoneState = await undoLastRestore(testDb);
    expect(undoneState.preferences?.shopName).toBe('Changed Name');
    expect(undoneState.hasUndoRestore).toBe(false);
    expect(snapshotFor(undoneState, TODAY).totalPacksSold).toBe(15);
    expect(snapshotFor(undoneState, TODAY).totalRemainingPacks).toBe(35);
  });

  it('saves, updates, clears, validates, and restores product imageDataUrl across .kwenta backups', async () => {
    const img1 = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const img2 = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
    const svgPayload = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';

    // Reject SVG on initializeShop
    await expect(
      initializeShop(
        {
          shopName: 'Photo Shop',
          language: 'fil',
          product: {
            name: 'Banana chips',
            artId: 'banana',
            imageDataUrl: svgPayload,
            priceCentavos: 2500,
            openingPacks: 20
          },
          businessDate: TODAY
        },
        testDb
      )
    ).rejects.toThrow(/Invalid product image data URL/);

    // Save valid imageDataUrl on initializeShop
    const init = await initializeShop(
      {
        shopName: 'Photo Shop',
        language: 'fil',
        product: {
          name: 'Banana chips',
          artId: 'banana',
          imageDataUrl: img1,
          priceCentavos: 2500,
          openingPacks: 20
        },
        businessDate: TODAY
      },
      testDb
    );
    const firstProdId = init.products[0].id;
    expect(init.products[0].imageDataUrl).toBe(img1);

    // Save valid imageDataUrl on addProduct and reject invalid
    await expect(
      addProduct(
        {
          name: 'Bad item',
          artId: 'pack',
          imageDataUrl: svgPayload,
          priceCentavos: 1000,
          openingPacks: 5,
          businessDate: TODAY
        },
        testDb
      )
    ).rejects.toThrow(/Invalid product image data URL/);

    const secondProd = await addProduct(
      {
        name: 'Chicharon',
        artId: 'crisps',
        imageDataUrl: img2,
        priceCentavos: 3500,
        openingPacks: 15,
        businessDate: TODAY
      },
      testDb
    );
    expect(secondProd.imageDataUrl).toBe(img2);

    // updateProduct with undefined leaves imageDataUrl unchanged
    const unchanged = await updateProduct(
      { id: firstProdId, name: 'Sweet Banana Chips', artId: 'banana', priceCentavos: 2600 },
      testDb
    );
    expect(unchanged.imageDataUrl).toBe(img1);

    // updateProduct with new valid imageDataUrl updates it
    const replaced = await updateProduct(
      { id: firstProdId, name: 'Sweet Banana Chips', artId: 'banana', priceCentavos: 2600, imageDataUrl: img2 },
      testDb
    );
    expect(replaced.imageDataUrl).toBe(img2);

    // updateProduct with SVG rejects
    await expect(
      updateProduct(
        { id: firstProdId, name: 'Sweet Banana Chips', artId: 'banana', priceCentavos: 2600, imageDataUrl: svgPayload },
        testDb
      )
    ).rejects.toThrow(/Invalid product image data URL/);

    // Export backup while firstProd has img2 and secondProd has img2
    const exported = await exportBackupFile(testDb);
    const parsed = parseAndValidateBackup(exported.content);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Clear imageDataUrl with null and ''
    const clearedNull = await updateProduct(
      { id: firstProdId, name: 'Sweet Banana Chips', artId: 'banana', priceCentavos: 2600, imageDataUrl: null },
      testDb
    );
    expect(clearedNull.imageDataUrl).toBeUndefined();

    const clearedEmpty = await updateProduct(
      { id: secondProd.id, name: 'Chicharon', artId: 'crisps', priceCentavos: 3500, imageDataUrl: '' },
      testDb
    );
    expect(clearedEmpty.imageDataUrl).toBeUndefined();

    // Restore from backup and confirm imageDataUrl is preserved
    const restored = await applyBackupRestore(parsed.backup, testDb);
    expect(restored.products.find((p) => p.id === firstProdId)?.imageDataUrl).toBe(img2);
    expect(restored.products.find((p) => p.id === secondProd.id)?.imageDataUrl).toBe(img2);
  });
});
