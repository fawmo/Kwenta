import { addDays, getDateRangeKeys, getDayOfMonth } from './calendar';
import type {
  BestSellerRow,
  ClosingEvaluation,
  ClosingPreviewRow,
  ClosingProductError,
  ClosingProductInput,
  DailyClosing,
  DaySnapshot,
  ExpenseRecord,
  Product,
  ProductDaySummary,
  PuhunanRecord,
  ReportBar,
  ReportPeriodData,
  SaleRecord,
  ShopDataDump,
  StockMovement
} from './types';

export interface DayComputationInput {
  businessDate: string;
  isClosed: boolean;
  products: Product[];
  stockMovements: StockMovement[];
  sales: SaleRecord[];
  puhunanEntries: PuhunanRecord[];
  expenses: ExpenseRecord[];
  dailyClosing?: DailyClosing;
}

export function computeDaySnapshot(input: DayComputationInput): DaySnapshot {
  const activeMovements = input.stockMovements.filter(
    (m) => m.businessDate === input.businessDate && !m.voidedAt
  );
  const activeSales = input.sales.filter(
    (s) => s.businessDate === input.businessDate && !s.voidedAt
  );
  const activePuhunan = input.puhunanEntries.filter(
    (p) => p.businessDate === input.businessDate && !p.voidedAt
  );
  const activeExpenses = input.expenses.filter(
    (e) => e.businessDate === input.businessDate && !e.voidedAt
  );

  const closingByProduct = new Map(
    (input.dailyClosing?.rows ?? []).map((r) => [r.productId, r])
  );

  const productSummaries: ProductDaySummary[] = input.products.map((product) => {
    const movs = activeMovements.filter((m) => m.productId === product.id);
    const openingPacks = movs
      .filter((m) => m.type === 'opening')
      .reduce((acc, m) => acc + m.qty, 0);
    const manualRestocked = movs
      .filter((m) => m.type === 'restock' && m.source !== 'closing')
      .reduce((acc, m) => acc + m.qty, 0);
    const closingRestocked = movs
      .filter((m) => m.type === 'restock' && m.source === 'closing')
      .reduce((acc, m) => acc + m.qty, 0);
    const manualSpoiled = movs
      .filter((m) => m.type === 'spoilage' && m.source !== 'closing')
      .reduce((acc, m) => acc + m.qty, 0);
    const closingSpoiled = movs
      .filter((m) => m.type === 'spoilage' && m.source === 'closing')
      .reduce((acc, m) => acc + m.qty, 0);

    const totalRestocked = manualRestocked + closingRestocked;
    const totalSpoiled = manualSpoiled + closingSpoiled;
    const availablePacks = openingPacks + totalRestocked - totalSpoiled;

    const prodSales = activeSales.filter((s) => s.productId === product.id);
    const loggedSales = prodSales.filter((s) => s.source === 'logged');
    const inferredSales = prodSales.filter((s) => s.source === 'closing_inferred');

    const loggedPacksSold = loggedSales.reduce((acc, s) => acc + s.qty, 0);
    const inferredPacksSold = inferredSales.reduce((acc, s) => acc + s.qty, 0);
    const totalPacksSold = loggedPacksSold + inferredPacksSold;

    const loggedSalesCentavos = loggedSales.reduce(
      (acc, s) => acc + s.qty * s.unitPriceCentavos,
      0
    );
    const inferredSalesCentavos = inferredSales.reduce(
      (acc, s) => acc + s.qty * s.unitPriceCentavos,
      0
    );
    const totalSalesCentavos = loggedSalesCentavos + inferredSalesCentavos;

    const expectedLeft = availablePacks - loggedPacksSold;
    const closingRow = closingByProduct.get(product.id);
    const actualLeft = closingRow ? closingRow.actualLeft : expectedLeft - inferredPacksSold;

    return {
      product,
      openingPacks,
      manualRestocked,
      closingRestocked,
      totalRestocked,
      manualSpoiled,
      closingSpoiled,
      totalSpoiled,
      availablePacks,
      loggedPacksSold,
      inferredPacksSold,
      totalPacksSold,
      expectedLeft,
      actualLeft,
      loggedSalesCentavos,
      inferredSalesCentavos,
      totalSalesCentavos
    };
  });

  // Include sales of any archived/deleted products not in `input.products`
  const knownProductIds = new Set(input.products.map((p) => p.id));
  const orphanSales = activeSales.filter((s) => !knownProductIds.has(s.productId));
  const orphanLoggedPacks = orphanSales
    .filter((s) => s.source === 'logged')
    .reduce((acc, s) => acc + s.qty, 0);
  const orphanInferredPacks = orphanSales
    .filter((s) => s.source === 'closing_inferred')
    .reduce((acc, s) => acc + s.qty, 0);
  const orphanLoggedCentavos = orphanSales
    .filter((s) => s.source === 'logged')
    .reduce((acc, s) => acc + s.qty * s.unitPriceCentavos, 0);
  const orphanInferredCentavos = orphanSales
    .filter((s) => s.source === 'closing_inferred')
    .reduce((acc, s) => acc + s.qty * s.unitPriceCentavos, 0);

  const loggedPacksSold =
    productSummaries.reduce((acc, r) => acc + r.loggedPacksSold, 0) + orphanLoggedPacks;
  const inferredPacksSold =
    productSummaries.reduce((acc, r) => acc + r.inferredPacksSold, 0) + orphanInferredPacks;
  const totalPacksSold = loggedPacksSold + inferredPacksSold;

  const loggedSalesCentavos =
    productSummaries.reduce((acc, r) => acc + r.loggedSalesCentavos, 0) + orphanLoggedCentavos;
  const inferredSalesCentavos =
    productSummaries.reduce((acc, r) => acc + r.inferredSalesCentavos, 0) + orphanInferredCentavos;
  const totalSalesCentavos = loggedSalesCentavos + inferredSalesCentavos;

  const totalPuhunanCentavos = activePuhunan.reduce((acc, p) => acc + p.amountCentavos, 0);
  const totalExpensesCentavos = activeExpenses.reduce((acc, e) => acc + e.amountCentavos, 0);
  const totalSpoiledPacks = activeMovements
    .filter((m) => m.type === 'spoilage')
    .reduce((acc, m) => acc + m.qty, 0);

  const profitCentavos = totalSalesCentavos - totalPuhunanCentavos - totalExpensesCentavos;
  const totalRemainingPacks = productSummaries.reduce(
    (acc, r) => acc + Math.max(0, r.actualLeft),
    0
  );

  return {
    businessDate: input.businessDate,
    isClosed: input.isClosed,
    products: productSummaries,
    loggedPacksSold,
    inferredPacksSold,
    totalPacksSold,
    loggedSalesCentavos,
    inferredSalesCentavos,
    totalSalesCentavos,
    totalPuhunanCentavos,
    totalExpensesCentavos,
    totalSpoiledPacks,
    profitCentavos,
    totalRemainingPacks
  };
}

export function validateAndComputeClosing(
  snapshot: DaySnapshot,
  draftInputs: ClosingProductInput[]
): ClosingEvaluation {
  const inputByProduct = new Map(draftInputs.map((d) => [d.productId, d]));
  const errors: ClosingProductError[] = [];
  const rows: ClosingPreviewRow[] = [];

  for (const prodSummary of snapshot.products) {
    const { product } = prodSummary;
    const draft = inputByProduct.get(product.id) ?? {
      productId: product.id,
      actualLeft: prodSummary.actualLeft,
      closingAdd: prodSummary.closingRestocked,
      closingWaste: prodSummary.closingSpoiled
    };

    const { actualLeft, closingAdd, closingWaste } = draft;
    const validNums =
      Number.isInteger(actualLeft) &&
      actualLeft >= 0 &&
      Number.isInteger(closingAdd) &&
      closingAdd >= 0 &&
      closingAdd <= 9999 &&
      Number.isInteger(closingWaste) &&
      closingWaste >= 0 &&
      closingWaste <= 9999;

    if (!validNums) {
      errors.push({
        productId: product.id,
        productName: product.name,
        code: 'invalid_number'
      });
    }

    const totalRestocked = prodSummary.manualRestocked + (Number.isInteger(closingAdd) ? closingAdd : 0);
    const totalSpoiled = prodSummary.manualSpoiled + (Number.isInteger(closingWaste) ? closingWaste : 0);
    const availablePacks = prodSummary.openingPacks + totalRestocked - totalSpoiled;
    const expectedLeft = availablePacks - prodSummary.loggedPacksSold;

    if (validNums && expectedLeft < 0) {
      errors.push({
        productId: product.id,
        productName: product.name,
        code: 'spoilage_exceeds_stock'
      });
    } else if (validNums && actualLeft > expectedLeft) {
      errors.push({
        productId: product.id,
        productName: product.name,
        code: 'actual_exceeds_expected',
        discrepancyPacks: actualLeft - expectedLeft
      });
    }

    const inferredPacksSold =
      validNums && expectedLeft >= 0 && actualLeft <= expectedLeft
        ? expectedLeft - actualLeft
        : 0;
    const totalPacksSold = prodSummary.loggedPacksSold + inferredPacksSold;
    const inferredSalesCentavos = inferredPacksSold * product.priceCentavos;
    const totalSalesCentavos = prodSummary.loggedSalesCentavos + inferredSalesCentavos;

    rows.push({
      product,
      openingPacks: prodSummary.openingPacks,
      manualRestocked: prodSummary.manualRestocked,
      closingAdd: Number.isInteger(closingAdd) ? closingAdd : 0,
      totalRestocked,
      manualSpoiled: prodSummary.manualSpoiled,
      closingWaste: Number.isInteger(closingWaste) ? closingWaste : 0,
      totalSpoiled,
      availablePacks,
      loggedPacksSold: prodSummary.loggedPacksSold,
      expectedLeft,
      actualLeft: Number.isInteger(actualLeft) ? actualLeft : 0,
      inferredPacksSold,
      totalPacksSold,
      loggedSalesCentavos: prodSummary.loggedSalesCentavos,
      inferredSalesCentavos,
      totalSalesCentavos,
      nextOpeningPacks: Number.isInteger(actualLeft) ? actualLeft : 0
    });
  }

  const loggedPacksSold = rows.reduce((acc, r) => acc + r.loggedPacksSold, 0);
  const inferredPacksSold = rows.reduce((acc, r) => acc + r.inferredPacksSold, 0);
  const totalPacksSold = loggedPacksSold + inferredPacksSold;
  const loggedSalesCentavos = rows.reduce((acc, r) => acc + r.loggedSalesCentavos, 0);
  const inferredSalesCentavos = rows.reduce((acc, r) => acc + r.inferredSalesCentavos, 0);
  const totalSalesCentavos = loggedSalesCentavos + inferredSalesCentavos;
  const totalSpoiledPacks = rows.reduce((acc, r) => acc + r.totalSpoiled, 0);
  const totalPuhunanCentavos = snapshot.totalPuhunanCentavos;
  const totalExpensesCentavos = snapshot.totalExpensesCentavos;
  const profitCentavos = totalSalesCentavos - totalPuhunanCentavos - totalExpensesCentavos;
  const nextOpeningTotalPacks = rows.reduce((acc, r) => acc + Math.max(0, r.nextOpeningPacks), 0);

  return {
    valid: errors.length === 0,
    errors,
    rows,
    loggedPacksSold,
    inferredPacksSold,
    totalPacksSold,
    loggedSalesCentavos,
    inferredSalesCentavos,
    totalSalesCentavos,
    totalPuhunanCentavos,
    totalExpensesCentavos,
    totalSpoiledPacks,
    profitCentavos,
    nextOpeningTotalPacks
  };
}

export function computeReportPeriod(params: {
  endDate: string;
  span: 1 | 7 | 30;
  products: Product[];
  sales: SaleRecord[];
  puhunanEntries: PuhunanRecord[];
  expenses: ExpenseRecord[];
  stockMovements: StockMovement[];
}): ReportPeriodData {
  const { endDate, span, products, sales, puhunanEntries, expenses, stockMovements } = params;
  const dateKeys = getDateRangeKeys(endDate, span);
  const dateSet = new Set(dateKeys);

  const productById = new Map(products.map((p) => [p.id, p]));

  const dailyRows = dateKeys.map((dateKey) => {
    const daySales = sales.filter((s) => s.businessDate === dateKey && !s.voidedAt);
    const dayPuhunan = puhunanEntries.filter((p) => p.businessDate === dateKey && !p.voidedAt);
    const dayExpenses = expenses.filter((e) => e.businessDate === dateKey && !e.voidedAt);
    const daySpoiled = stockMovements.filter(
      (m) => m.businessDate === dateKey && m.type === 'spoilage' && !m.voidedAt
    );

    const packsSold = daySales.reduce((acc, s) => acc + s.qty, 0);
    const salesCentavos = daySales.reduce((acc, s) => acc + s.qty * s.unitPriceCentavos, 0);
    const puhunanCentavos = dayPuhunan.reduce((acc, p) => acc + p.amountCentavos, 0);
    const expensesCentavos = dayExpenses.reduce((acc, e) => acc + e.amountCentavos, 0);
    const spoiledPacks = daySpoiled.reduce((acc, m) => acc + m.qty, 0);
    const profitCentavos = salesCentavos - puhunanCentavos - expensesCentavos;

    return {
      businessDate: dateKey,
      packsSold,
      salesCentavos,
      puhunanCentavos,
      expensesCentavos,
      spoiledPacks,
      profitCentavos
    };
  });

  const totalPacksSold = dailyRows.reduce((acc, d) => acc + d.packsSold, 0);
  const totalSalesCentavos = dailyRows.reduce((acc, d) => acc + d.salesCentavos, 0);
  const totalPuhunanCentavos = dailyRows.reduce((acc, d) => acc + d.puhunanCentavos, 0);
  const totalExpensesCentavos = dailyRows.reduce((acc, d) => acc + d.expensesCentavos, 0);
  const totalSpoiledPacks = dailyRows.reduce((acc, d) => acc + d.spoiledPacks, 0);
  const profitCentavos = totalSalesCentavos - totalPuhunanCentavos - totalExpensesCentavos;

  // Best sellers ranked by packs sold (tie-break by salesCentavos)
  const sellerMap = new Map<string, BestSellerRow>();
  for (const s of sales) {
    if (!dateSet.has(s.businessDate) || s.voidedAt) continue;
    const prod = productById.get(s.productId);
    const existing = sellerMap.get(s.productId);
    if (existing) {
      existing.packsSold += s.qty;
      existing.salesCentavos += s.qty * s.unitPriceCentavos;
    } else {
      sellerMap.set(s.productId, {
        productId: s.productId,
        productName: prod?.name ?? s.productNameSnapshot,
        artId: prod?.artId ?? 'pack',
        imageDataUrl: prod?.imageDataUrl,
        packsSold: s.qty,
        salesCentavos: s.qty * s.unitPriceCentavos
      });
    }
  }
  const bestSellers = Array.from(sellerMap.values()).sort(
    (a, b) => b.packsSold - a.packsSold || b.salesCentavos - a.salesCentavos
  );

  // Trend bars: 1 day = none, 7 days = 7 daily bars, 30 days = 6 five-day bucket bars
  const bars: ReportBar[] = [];
  if (span > 1) {
    const step = span === 30 ? 5 : 1;
    for (let i = 0; i < dailyRows.length; i += step) {
      const slice = dailyRows.slice(i, i + step);
      const first = slice[0];
      const last = slice[slice.length - 1];
      bars.push({
        startDate: first.businessDate,
        endDate: last.businessDate,
        label:
          step === 1
            ? String(getDayOfMonth(first.businessDate))
            : `${getDayOfMonth(first.businessDate)}–${getDayOfMonth(last.businessDate)}`,
        profitCentavos: slice.reduce((acc, d) => acc + d.profitCentavos, 0),
        salesCentavos: slice.reduce((acc, d) => acc + d.salesCentavos, 0),
        packsSold: slice.reduce((acc, d) => acc + d.packsSold, 0)
      });
    }
  }

  return {
    span,
    startDate: dateKeys[0],
    endDate,
    totalPacksSold,
    totalSalesCentavos,
    totalPuhunanCentavos,
    totalExpensesCentavos,
    totalSpoiledPacks,
    profitCentavos,
    bars,
    bestSellers,
    dailyRows
  };
}

/**
 * Isolated demo seed ("Tindahan ni Liza") matching the mockup figures under Option B:
 * Banana chips 24 × ₱25 = ₱600, Chicharon 10 × ₱35 = ₱350, Polvoron 20 × ₱15 = ₱300
 * Total: 54 packs, ₱1,250 sales, ₱740 overall puhunan, ₱60 transport expense, ₱450 profit.
 */
export function buildDemoSeedData(todayKey: string): ShopDataDump {
  const now = new Date().toISOString();
  const products: Product[] = [
    {
      id: 'demo-banana',
      name: 'Banana chips',
      artId: 'banana',
      priceCentavos: 2500,
      active: true,
      sortOrder: 0,
      createdAt: now
    },
    {
      id: 'demo-chicharon',
      name: 'Chicharon',
      artId: 'crisps',
      priceCentavos: 3500,
      active: true,
      sortOrder: 1,
      createdAt: now
    },
    {
      id: 'demo-polvoron',
      name: 'Polvoron',
      artId: 'sweets',
      priceCentavos: 1500,
      active: true,
      sortOrder: 2,
      createdAt: now
    }
  ];

  const yesterday = addDays(todayKey, -1);

  return {
    preferences: {
      id: 'default',
      shopName: 'Tindahan ni Liza',
      language: 'fil',
      theme: 'light',
      textSize: 'standard',
      productView: 'grid',
      onboarded: true,
      isDemo: true,
      activeBusinessDate: todayKey,
      updatedAt: now
    },
    products,
    businessDays: [
      { businessDate: yesterday, status: 'closed', openedAt: now, closedAt: now },
      { businessDate: todayKey, status: 'open', openedAt: now }
    ],
    stockMovements: [
      {
        id: 'demo-open-banana',
        businessDate: todayKey,
        productId: 'demo-banana',
        type: 'opening',
        qty: 50,
        source: 'manual',
        createdAt: now
      },
      {
        id: 'demo-open-chicharon',
        businessDate: todayKey,
        productId: 'demo-chicharon',
        type: 'opening',
        qty: 30,
        source: 'manual',
        createdAt: now
      },
      {
        id: 'demo-open-polvoron',
        businessDate: todayKey,
        productId: 'demo-polvoron',
        type: 'opening',
        qty: 40,
        source: 'manual',
        createdAt: now
      }
    ],
    sales: [
      // Yesterday sample for 7-day report demo
      {
        id: 'demo-sale-y1',
        businessDate: yesterday,
        productId: 'demo-banana',
        productNameSnapshot: 'Banana chips',
        qty: 18,
        unitPriceCentavos: 2500,
        source: 'logged',
        createdAt: now
      },
      {
        id: 'demo-sale-y2',
        businessDate: yesterday,
        productId: 'demo-chicharon',
        productNameSnapshot: 'Chicharon',
        qty: 8,
        unitPriceCentavos: 3500,
        source: 'logged',
        createdAt: now
      },
      {
        id: 'demo-sale-y3',
        businessDate: yesterday,
        productId: 'demo-polvoron',
        productNameSnapshot: 'Polvoron',
        qty: 15,
        unitPriceCentavos: 1500,
        source: 'logged',
        createdAt: now
      },
      // Today's exact acceptance figures
      {
        id: 'demo-sale-1',
        businessDate: todayKey,
        productId: 'demo-banana',
        productNameSnapshot: 'Banana chips',
        qty: 24,
        unitPriceCentavos: 2500,
        source: 'logged',
        createdAt: now
      },
      {
        id: 'demo-sale-2',
        businessDate: todayKey,
        productId: 'demo-chicharon',
        productNameSnapshot: 'Chicharon',
        qty: 10,
        unitPriceCentavos: 3500,
        source: 'logged',
        createdAt: now
      },
      {
        id: 'demo-sale-3',
        businessDate: todayKey,
        productId: 'demo-polvoron',
        productNameSnapshot: 'Polvoron',
        qty: 20,
        unitPriceCentavos: 1500,
        source: 'logged',
        createdAt: now
      }
    ],
    puhunanEntries: [
      {
        id: 'demo-puhunan-y',
        businessDate: yesterday,
        amountCentavos: 56000,
        note: 'Puhunan ng paninda',
        createdAt: now
      },
      {
        id: 'demo-puhunan-today',
        businessDate: todayKey,
        amountCentavos: 74000,
        note: 'Kabuuang puhunan',
        createdAt: now
      }
    ],
    expenses: [
      {
        id: 'demo-exp-y',
        businessDate: yesterday,
        category: 'packaging',
        amountCentavos: 4500,
        createdAt: now
      },
      {
        id: 'demo-exp-today',
        businessDate: todayKey,
        category: 'transport',
        amountCentavos: 6000,
        createdAt: now
      }
    ],
    dailyClosings: []
  };
}
