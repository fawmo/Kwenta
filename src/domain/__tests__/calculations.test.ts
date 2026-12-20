import { describe, expect, it } from 'vitest';
import {
  buildDemoSeedData,
  computeDaySnapshot,
  computeReportPeriod,
  validateAndComputeClosing
} from '../calculations';
import { getManilaDateKey } from '../calendar';
import { formatPeso, parsePesoInput } from '../money';
import type { Product, SaleRecord, StockMovement } from '../types';

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'p1',
  name: 'Banana chips',
  artId: 'banana',
  priceCentavos: 2500,
  active: true,
  sortOrder: 0,
  createdAt: '2026-12-20T00:00:00.000Z',
  ...overrides
});

describe('money & calendar utilities', () => {
  it('formats integer centavos cleanly in pesos', () => {
    expect(formatPeso(0)).toBe('₱0');
    expect(formatPeso(125000)).toBe('₱1,250');
    expect(formatPeso(1250)).toBe('₱12.50');
    expect(formatPeso(-6000)).toBe('−₱60');
    expect(formatPeso(2500, { signed: true })).toBe('+₱25');
  });

  it('parses valid peso inputs strictly into integer centavos', () => {
    expect(parsePesoInput('25')).toEqual({ ok: true, centavos: 2500 });
    expect(parsePesoInput('12.5')).toEqual({ ok: true, centavos: 1250 });
    expect(parsePesoInput('0', { allowZero: true })).toEqual({ ok: true, centavos: 0 });
    expect(parsePesoInput('0', { allowZero: false })).toEqual({ ok: false });
    expect(parsePesoInput('-5')).toEqual({ ok: false });
    expect(parsePesoInput('12.345')).toEqual({ ok: false });
  });

  it('groups business days strictly in Asia/Manila (UTC+8)', () => {
    const beforeMidnightManila = new Date('2026-12-20T15:55:00.000Z'); // 23:55 +08:00
    const afterMidnightManila = new Date('2026-12-20T16:05:00.000Z'); // 00:05 +08:00 next day
    expect(getManilaDateKey(beforeMidnightManila)).toBe('2026-12-20');
    expect(getManilaDateKey(afterMidnightManila)).toBe('2026-12-21');
  });
});

describe('Option B calculations & closing acceptance examples', () => {
  it('Scenario 1: Start with 50 packs, log 12, count 20 left -> infer 18, total 30 sold', () => {
    const p1 = makeProduct();
    const movements: StockMovement[] = [
      { id: 'm1', businessDate: '2026-12-20', productId: 'p1', type: 'opening', qty: 50, source: 'manual', createdAt: '2026-12-20T00:00:00Z' }
    ];
    const sales: SaleRecord[] = [
      { id: 's1', businessDate: '2026-12-20', productId: 'p1', productNameSnapshot: 'Banana chips', qty: 12, unitPriceCentavos: 2500, source: 'logged', createdAt: '2026-12-20T01:00:00Z' }
    ];

    const snap = computeDaySnapshot({
      businessDate: '2026-12-20',
      isClosed: false,
      products: [p1],
      stockMovements: movements,
      sales,
      puhunanEntries: [],
      expenses: []
    });

    const evalResult = validateAndComputeClosing(snap, [
      { productId: 'p1', actualLeft: 20, closingAdd: 0, closingWaste: 0 }
    ]);

    expect(evalResult.valid).toBe(true);
    expect(evalResult.loggedPacksSold).toBe(12);
    expect(evalResult.inferredPacksSold).toBe(18);
    expect(evalResult.totalPacksSold).toBe(30);
    expect(evalResult.totalSalesCentavos).toBe(75000);
    expect(evalResult.nextOpeningTotalPacks).toBe(20);
  });

  it('Scenario 2 (Count-only): Start with 50, log none, count 20 left -> 30 sold', () => {
    const p1 = makeProduct();
    const snap = computeDaySnapshot({
      businessDate: '2026-12-20',
      isClosed: false,
      products: [p1],
      stockMovements: [
        { id: 'm1', businessDate: '2026-12-20', productId: 'p1', type: 'opening', qty: 50, source: 'manual', createdAt: '2026-12-20T00:00:00Z' }
      ],
      sales: [],
      puhunanEntries: [],
      expenses: []
    });

    const evalResult = validateAndComputeClosing(snap, [
      { productId: 'p1', actualLeft: 20, closingAdd: 0, closingWaste: 0 }
    ]);

    expect(evalResult.valid).toBe(true);
    expect(evalResult.loggedPacksSold).toBe(0);
    expect(evalResult.inferredPacksSold).toBe(30);
    expect(evalResult.totalPacksSold).toBe(30);
    expect(evalResult.totalSalesCentavos).toBe(75000);
  });

  it('Scenario 3: Start 50, add 10, spoil 2, log 12, count 20 left, overall puhunan ₱600, expenses ₱60 -> 38 sold, ₱950 sales, 2 spoiled, ₱290 profit', () => {
    const p1 = makeProduct({ priceCentavos: 2500 });
    const snap = computeDaySnapshot({
      businessDate: '2026-12-20',
      isClosed: false,
      products: [p1],
      stockMovements: [
        { id: 'm1', businessDate: '2026-12-20', productId: 'p1', type: 'opening', qty: 50, source: 'manual', createdAt: '2026-12-20T00:00:00Z' }
      ],
      sales: [
        { id: 's1', businessDate: '2026-12-20', productId: 'p1', productNameSnapshot: 'Banana chips', qty: 12, unitPriceCentavos: 2500, source: 'logged', createdAt: '2026-12-20T01:00:00Z' }
      ],
      puhunanEntries: [
        { id: 'pu1', businessDate: '2026-12-20', amountCentavos: 60000, createdAt: '2026-12-20T00:30:00Z' }
      ],
      expenses: [
        { id: 'e1', businessDate: '2026-12-20', category: 'transport', amountCentavos: 6000, createdAt: '2026-12-20T02:00:00Z' }
      ]
    });

    const evalResult = validateAndComputeClosing(snap, [
      { productId: 'p1', actualLeft: 20, closingAdd: 10, closingWaste: 2 }
    ]);

    expect(evalResult.valid).toBe(true);
    expect(evalResult.inferredPacksSold).toBe(26);
    expect(evalResult.totalPacksSold).toBe(38);
    expect(evalResult.totalSalesCentavos).toBe(95000);
    expect(evalResult.totalPuhunanCentavos).toBe(60000);
    expect(evalResult.totalExpensesCentavos).toBe(6000);
    expect(evalResult.totalSpoiledPacks).toBe(2);
    expect(evalResult.profitCentavos).toBe(29000);
    expect(evalResult.nextOpeningTotalPacks).toBe(20);
  });

  it('Scenario 4: Start 50, log 12, count 40 left -> flags discrepancy of 2 packs and blocks close', () => {
    const p1 = makeProduct();
    const snap = computeDaySnapshot({
      businessDate: '2026-12-20',
      isClosed: false,
      products: [p1],
      stockMovements: [
        { id: 'm1', businessDate: '2026-12-20', productId: 'p1', type: 'opening', qty: 50, source: 'manual', createdAt: '2026-12-20T00:00:00Z' }
      ],
      sales: [
        { id: 's1', businessDate: '2026-12-20', productId: 'p1', productNameSnapshot: 'Banana chips', qty: 12, unitPriceCentavos: 2500, source: 'logged', createdAt: '2026-12-20T01:00:00Z' }
      ],
      puhunanEntries: [],
      expenses: []
    });

    const evalResult = validateAndComputeClosing(snap, [
      { productId: 'p1', actualLeft: 40, closingAdd: 0, closingWaste: 0 }
    ]);

    expect(evalResult.valid).toBe(false);
    expect(evalResult.errors).toEqual([
      {
        productId: 'p1',
        productName: 'Banana chips',
        code: 'actual_exceeds_expected',
        discrepancyPacks: 2
      }
    ]);
  });

  it('Scenario 5: Demo shop matches 54 packs, ₱1,250 sales, ₱740 overall puhunan, ₱60 transport, ₱450 profit', () => {
    const demo = buildDemoSeedData('2026-12-20');
    const snap = computeDaySnapshot({
      businessDate: '2026-12-20',
      isClosed: false,
      products: demo.products,
      stockMovements: demo.stockMovements,
      sales: demo.sales,
      puhunanEntries: demo.puhunanEntries,
      expenses: demo.expenses
    });

    expect(snap.totalPacksSold).toBe(54);
    expect(snap.totalSalesCentavos).toBe(125000);
    expect(snap.totalPuhunanCentavos).toBe(74000);
    expect(snap.totalExpensesCentavos).toBe(6000);
    expect(snap.profitCentavos).toBe(45000);
  });

  it('handles negative profit (Lugi), zero sales, and historical sale price immutability', () => {
    const p1 = makeProduct({ priceCentavos: 3000 }); // price changed to ₱30 today
    const sales: SaleRecord[] = [
      // Yesterday's sale recorded at historical ₱25
      { id: 's-old', businessDate: '2026-12-19', productId: 'p1', productNameSnapshot: 'Banana chips', qty: 10, unitPriceCentavos: 2500, source: 'logged', createdAt: '2026-12-19T05:00:00Z' }
    ];
    const report = computeReportPeriod({
      endDate: '2026-12-20',
      span: 7,
      products: [p1],
      sales,
      puhunanEntries: [
        { id: 'pu1', businessDate: '2026-12-20', amountCentavos: 100000, createdAt: '2026-12-20T01:00:00Z' }
      ],
      expenses: [
        { id: 'e1', businessDate: '2026-12-20', category: 'transport', amountCentavos: 6000, createdAt: '2026-12-20T01:00:00Z' }
      ],
      stockMovements: []
    });

    expect(report.totalSalesCentavos).toBe(25000); // historical ₱25 preserved
    expect(report.totalPuhunanCentavos).toBe(100000);
    expect(report.totalExpensesCentavos).toBe(6000);
    expect(report.profitCentavos).toBe(-81000); // Lugi
    expect(report.bars).toHaveLength(7);
  });
});
