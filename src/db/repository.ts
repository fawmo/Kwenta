import { computeDataHash, serializeBackup } from '../domain/backup';
import {
  buildDemoSeedData,
  computeDaySnapshot,
  validateAndComputeClosing
} from '../domain/calculations';
import { getManilaDateKey, isValidDateKey } from '../domain/calendar';
import { isValidProductImageDataUrl } from '../domain/imageUpload';
import type {
  BackupMetadata,
  BusinessDay,
  ClosingEvaluation,
  ClosingProductInput,
  DailyClosing,
  DailyClosingRow,
  ExpenseCategory,
  ExpenseRecord,
  KwentaBackupFileV1,
  Language,
  PackArtId,
  Product,
  PuhunanRecord,
  SaleRecord,
  ShopDataDump,
  ShopPreferences,
  StockMovement
} from '../domain/types';
import { db, KwentaDatabase } from './database';

export interface ShopStateBundle {
  preferences: ShopPreferences | null;
  products: Product[];
  businessDays: BusinessDay[];
  stockMovements: StockMovement[];
  sales: SaleRecord[];
  puhunanEntries: PuhunanRecord[];
  expenses: ExpenseRecord[];
  dailyClosings: DailyClosing[];
  backupMeta: BackupMetadata;
  hasUndoRestore: boolean;
  currentDataHash: string;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `kw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function assertDateKey(dateKey: string): void {
  if (!isValidDateKey(dateKey)) {
    throw new Error(`Invalid business date: ${dateKey}`);
  }
}

function assertPositiveInt(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
}

function assertNonNegativeInt(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer`);
  }
}

function validateOptionalImageDataUrl(imageDataUrl: string | undefined): string | undefined {
  if (imageDataUrl === undefined || imageDataUrl === '') {
    return undefined;
  }
  if (!isValidProductImageDataUrl(imageDataUrl)) {
    throw new Error('Invalid product image data URL');
  }
  return imageDataUrl;
}

function slugifyShopName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'shop';
}

function allTables(database: KwentaDatabase) {
  return [
    database.preferences,
    database.products,
    database.businessDays,
    database.stockMovements,
    database.sales,
    database.puhunanEntries,
    database.expenses,
    database.dailyClosings,
    database.backupMeta,
    database.restoreUndo
  ];
}

async function clearShopDataTables(database: KwentaDatabase): Promise<void> {
  await Promise.all([
    database.preferences.clear(),
    database.products.clear(),
    database.businessDays.clear(),
    database.stockMovements.clear(),
    database.sales.clear(),
    database.puhunanEntries.clear(),
    database.expenses.clear(),
    database.dailyClosings.clear()
  ]);
}

async function touchBackupMeta(database: KwentaDatabase, now: string): Promise<void> {
  const existing = await database.backupMeta.get('default');
  await database.backupMeta.put({
    id: 'default',
    lastBackupAt: existing?.lastBackupAt,
    lastBackupFilename: existing?.lastBackupFilename,
    lastBackupDataHash: existing?.lastBackupDataHash,
    lastModifiedAt: now
  });
}

async function ensureBusinessDay(
  database: KwentaDatabase,
  businessDate: string,
  now: string
): Promise<void> {
  const existing = await database.businessDays.get(businessDate);
  if (!existing) {
    await database.businessDays.add({
      businessDate,
      status: 'open',
      openedAt: now
    });
  }
}

async function readOrderedShopTables(database: KwentaDatabase): Promise<{
  preferences: ShopPreferences | null;
  products: Product[];
  businessDays: BusinessDay[];
  stockMovements: StockMovement[];
  sales: SaleRecord[];
  puhunanEntries: PuhunanRecord[];
  expenses: ExpenseRecord[];
  dailyClosings: DailyClosing[];
}> {
  const [
    preferences,
    products,
    businessDays,
    stockMovements,
    sales,
    puhunanEntries,
    expenses,
    dailyClosings
  ] = await Promise.all([
    database.preferences.get('default'),
    database.products.orderBy('sortOrder').toArray(),
    database.businessDays.orderBy('businessDate').toArray(),
    database.stockMovements.toArray(),
    database.sales.toArray(),
    database.puhunanEntries.toArray(),
    database.expenses.toArray(),
    database.dailyClosings.orderBy('businessDate').toArray()
  ]);

  return {
    preferences: preferences ?? null,
    products,
    businessDays,
    stockMovements,
    sales,
    puhunanEntries,
    expenses,
    dailyClosings
  };
}

export async function loadAppState(database: KwentaDatabase = db): Promise<ShopStateBundle> {
  return database.transaction('r', allTables(database), async () => {
    const tables = await readOrderedShopTables(database);
    const [meta, undoRecord] = await Promise.all([
      database.backupMeta.get('default'),
      database.restoreUndo.get('default')
    ]);

    const backupMeta: BackupMetadata = meta ?? {
      id: 'default',
      lastModifiedAt: tables.preferences?.updatedAt ?? new Date().toISOString()
    };

    const currentDataHash = tables.preferences
      ? computeDataHash({
          preferences: tables.preferences,
          products: tables.products,
          businessDays: tables.businessDays,
          stockMovements: tables.stockMovements,
          sales: tables.sales,
          puhunanEntries: tables.puhunanEntries,
          expenses: tables.expenses,
          dailyClosings: tables.dailyClosings
        })
      : '';

    return {
      ...tables,
      backupMeta,
      hasUndoRestore: Boolean(undoRecord),
      currentDataHash
    };
  });
}

export async function initializeShop(
  params: {
    shopName: string;
    language: Language;
    product: {
      name: string;
      artId: PackArtId;
      imageDataUrl?: string;
      priceCentavos: number;
      openingPacks: number;
    };
    initialPuhunanCentavos?: number;
    businessDate?: string;
  },
  database: KwentaDatabase = db
): Promise<ShopStateBundle> {
  const shopName = params.shopName.trim();
  if (!shopName) {
    throw new Error('Shop name is required');
  }
  const productName = params.product.name.trim();
  if (!productName) {
    throw new Error('Product name is required');
  }
  assertPositiveInt(params.product.priceCentavos, 'Product price');
  assertNonNegativeInt(params.product.openingPacks, 'Opening packs');
  const validatedImageDataUrl = validateOptionalImageDataUrl(params.product.imageDataUrl);
  if (params.initialPuhunanCentavos !== undefined) {
    assertNonNegativeInt(params.initialPuhunanCentavos, 'Initial puhunan');
  }

  const businessDate = params.businessDate ?? getManilaDateKey();
  assertDateKey(businessDate);
  const now = new Date().toISOString();

  await database.transaction('rw', allTables(database), async () => {
    await clearShopDataTables(database);
    await database.backupMeta.clear();
    await database.restoreUndo.clear();

    const preferences: ShopPreferences = {
      id: 'default',
      shopName,
      language: params.language,
      theme: 'light',
      textSize: 'standard',
      productView: 'grid',
      onboarded: true,
      isDemo: false,
      activeBusinessDate: businessDate,
      updatedAt: now
    };

    const product: Product = {
      id: generateId(),
      name: productName,
      artId: params.product.artId,
      ...(validatedImageDataUrl ? { imageDataUrl: validatedImageDataUrl } : {}),
      priceCentavos: params.product.priceCentavos,
      active: true,
      sortOrder: 0,
      createdAt: now
    };

    const businessDay: BusinessDay = {
      businessDate,
      status: 'open',
      openedAt: now
    };

    const openingMovement: StockMovement = {
      id: generateId(),
      businessDate,
      productId: product.id,
      type: 'opening',
      qty: params.product.openingPacks,
      source: 'manual',
      createdAt: now
    };

    await database.preferences.put(preferences);
    await database.products.add(product);
    await database.businessDays.put(businessDay);
    await database.stockMovements.add(openingMovement);

    if (params.initialPuhunanCentavos && params.initialPuhunanCentavos > 0) {
      const puhunan: PuhunanRecord = {
        id: generateId(),
        businessDate,
        amountCentavos: params.initialPuhunanCentavos,
        createdAt: now
      };
      await database.puhunanEntries.add(puhunan);
    }

    await database.backupMeta.put({
      id: 'default',
      lastModifiedAt: now
    });
  });

  return loadAppState(database);
}

export async function loadDemoShop(
  language: Language = 'fil',
  businessDate?: string,
  database: KwentaDatabase = db
): Promise<ShopStateBundle> {
  const todayKey = businessDate ?? getManilaDateKey();
  assertDateKey(todayKey);
  const seed = buildDemoSeedData(todayKey);
  const now = new Date().toISOString();
  seed.preferences.language = language;
  seed.preferences.updatedAt = now;

  await database.transaction('rw', allTables(database), async () => {
    await clearShopDataTables(database);
    await database.backupMeta.clear();
    await database.restoreUndo.clear();

    await database.preferences.put(seed.preferences);
    if (seed.products.length > 0) await database.products.bulkPut(seed.products);
    if (seed.businessDays.length > 0) await database.businessDays.bulkPut(seed.businessDays);
    if (seed.stockMovements.length > 0) await database.stockMovements.bulkPut(seed.stockMovements);
    if (seed.sales.length > 0) await database.sales.bulkPut(seed.sales);
    if (seed.puhunanEntries.length > 0) await database.puhunanEntries.bulkPut(seed.puhunanEntries);
    if (seed.expenses.length > 0) await database.expenses.bulkPut(seed.expenses);
    if (seed.dailyClosings.length > 0) await database.dailyClosings.bulkPut(seed.dailyClosings);

    await database.backupMeta.put({
      id: 'default',
      lastModifiedAt: now
    });
  });

  return loadAppState(database);
}

export async function exitDemoShop(database: KwentaDatabase = db): Promise<void> {
  await database.transaction('rw', allTables(database), async () => {
    await clearShopDataTables(database);
    await database.backupMeta.clear();
    await database.restoreUndo.clear();
  });
}

export async function updatePreferences(
  patch: Partial<
    Pick<
      ShopPreferences,
      'shopName' | 'language' | 'theme' | 'textSize' | 'productView' | 'activeBusinessDate'
    >
  >,
  database: KwentaDatabase = db
): Promise<ShopPreferences> {
  if (patch.shopName !== undefined && !patch.shopName.trim()) {
    throw new Error('Shop name cannot be empty');
  }
  if (patch.activeBusinessDate !== undefined) {
    assertDateKey(patch.activeBusinessDate);
  }

  const now = new Date().toISOString();
  return database.transaction('rw', [database.preferences, database.backupMeta], async () => {
    const existing = await database.preferences.get('default');
    if (!existing) {
      throw new Error('Shop is not initialized');
    }

    const updated: ShopPreferences = {
      ...existing,
      ...patch,
      shopName: patch.shopName !== undefined ? patch.shopName.trim() : existing.shopName,
      updatedAt: now
    };

    await database.preferences.put(updated);
    await touchBackupMeta(database, now);
    return updated;
  });
}

export async function recordSale(
  params: { businessDate: string; productId: string; qty: number },
  database: KwentaDatabase = db
): Promise<SaleRecord> {
  assertDateKey(params.businessDate);
  assertPositiveInt(params.qty, 'Sale quantity');
  const now = new Date().toISOString();

  return database.transaction(
    'rw',
    [
      database.products,
      database.businessDays,
      database.stockMovements,
      database.sales,
      database.backupMeta
    ],
    async () => {
      const product = await database.products.get(params.productId);
      if (!product || !product.active) {
        throw new Error('Product not found or inactive');
      }

      const [movements, sales] = await Promise.all([
        database.stockMovements
          .where('[businessDate+productId]')
          .equals([params.businessDate, params.productId])
          .toArray(),
        database.sales
          .where('[businessDate+productId]')
          .equals([params.businessDate, params.productId])
          .toArray()
      ]);

      let opening = 0;
      let restocked = 0;
      let spoiled = 0;
      for (const m of movements) {
        if (m.voidedAt) continue;
        if (m.type === 'opening') opening += m.qty;
        else if (m.type === 'restock') restocked += m.qty;
        else if (m.type === 'spoilage') spoiled += m.qty;
      }

      let sold = 0;
      for (const s of sales) {
        if (s.voidedAt) continue;
        sold += s.qty;
      }

      const onHand = opening + restocked - spoiled - sold;
      if (params.qty > onHand) {
        throw new Error(`Cannot sell ${params.qty} pack(s): only ${Math.max(0, onHand)} left`);
      }

      await ensureBusinessDay(database, params.businessDate, now);

      const sale: SaleRecord = {
        id: generateId(),
        businessDate: params.businessDate,
        productId: product.id,
        productNameSnapshot: product.name,
        qty: params.qty,
        unitPriceCentavos: product.priceCentavos,
        source: 'logged',
        createdAt: now
      };

      await database.sales.add(sale);
      await touchBackupMeta(database, now);
      return sale;
    }
  );
}

export async function voidSale(saleId: string, database: KwentaDatabase = db): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.sales, database.backupMeta], async () => {
    const existing = await database.sales.get(saleId);
    if (!existing) {
      throw new Error('Sale record not found');
    }
    await database.sales.put({ ...existing, voidedAt: now });
    await touchBackupMeta(database, now);
  });
}

export async function restoreSale(saleId: string, database: KwentaDatabase = db): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.sales, database.backupMeta], async () => {
    const existing = await database.sales.get(saleId);
    if (!existing) {
      throw new Error('Sale record not found');
    }
    const restored: SaleRecord = { ...existing };
    delete restored.voidedAt;
    await database.sales.put(restored);
    await touchBackupMeta(database, now);
  });
}

export async function recordPuhunan(
  params: { businessDate: string; amountCentavos: number; note?: string },
  database: KwentaDatabase = db
): Promise<PuhunanRecord> {
  assertDateKey(params.businessDate);
  assertPositiveInt(params.amountCentavos, 'Puhunan amount');
  const now = new Date().toISOString();
  const trimmedNote = params.note?.trim();

  return database.transaction(
    'rw',
    [database.puhunanEntries, database.businessDays, database.backupMeta],
    async () => {
      await ensureBusinessDay(database, params.businessDate, now);
      const record: PuhunanRecord = {
        id: generateId(),
        businessDate: params.businessDate,
        amountCentavos: params.amountCentavos,
        ...(trimmedNote ? { note: trimmedNote } : {}),
        createdAt: now
      };
      await database.puhunanEntries.add(record);
      await touchBackupMeta(database, now);
      return record;
    }
  );
}

export async function voidPuhunan(id: string, database: KwentaDatabase = db): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.puhunanEntries, database.backupMeta], async () => {
    const existing = await database.puhunanEntries.get(id);
    if (!existing) {
      throw new Error('Puhunan record not found');
    }
    await database.puhunanEntries.put({ ...existing, voidedAt: now });
    await touchBackupMeta(database, now);
  });
}

export async function restorePuhunan(id: string, database: KwentaDatabase = db): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.puhunanEntries, database.backupMeta], async () => {
    const existing = await database.puhunanEntries.get(id);
    if (!existing) {
      throw new Error('Puhunan record not found');
    }
    const restored: PuhunanRecord = { ...existing };
    delete restored.voidedAt;
    await database.puhunanEntries.put(restored);
    await touchBackupMeta(database, now);
  });
}

export async function recordExpense(
  params: {
    businessDate: string;
    category: ExpenseCategory;
    amountCentavos: number;
    note?: string;
  },
  database: KwentaDatabase = db
): Promise<ExpenseRecord> {
  assertDateKey(params.businessDate);
  assertPositiveInt(params.amountCentavos, 'Expense amount');
  const now = new Date().toISOString();
  const trimmedNote = params.note?.trim();

  return database.transaction(
    'rw',
    [database.expenses, database.businessDays, database.backupMeta],
    async () => {
      await ensureBusinessDay(database, params.businessDate, now);
      const record: ExpenseRecord = {
        id: generateId(),
        businessDate: params.businessDate,
        category: params.category,
        amountCentavos: params.amountCentavos,
        ...(trimmedNote ? { note: trimmedNote } : {}),
        createdAt: now
      };
      await database.expenses.add(record);
      await touchBackupMeta(database, now);
      return record;
    }
  );
}

export async function voidExpense(id: string, database: KwentaDatabase = db): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.expenses, database.backupMeta], async () => {
    const existing = await database.expenses.get(id);
    if (!existing) {
      throw new Error('Expense record not found');
    }
    await database.expenses.put({ ...existing, voidedAt: now });
    await touchBackupMeta(database, now);
  });
}

export async function restoreExpense(id: string, database: KwentaDatabase = db): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.expenses, database.backupMeta], async () => {
    const existing = await database.expenses.get(id);
    if (!existing) {
      throw new Error('Expense record not found');
    }
    const restored: ExpenseRecord = { ...existing };
    delete restored.voidedAt;
    await database.expenses.put(restored);
    await touchBackupMeta(database, now);
  });
}

export async function addProduct(
  params: {
    name: string;
    artId: PackArtId;
    imageDataUrl?: string;
    priceCentavos: number;
    openingPacks: number;
    businessDate: string;
  },
  database: KwentaDatabase = db
): Promise<Product> {
  const name = params.name.trim();
  if (!name) {
    throw new Error('Product name is required');
  }
  assertPositiveInt(params.priceCentavos, 'Product price');
  assertNonNegativeInt(params.openingPacks, 'Opening packs');
  assertDateKey(params.businessDate);
  const validatedImageDataUrl = validateOptionalImageDataUrl(params.imageDataUrl);
  const now = new Date().toISOString();

  return database.transaction(
    'rw',
    [database.products, database.stockMovements, database.businessDays, database.backupMeta],
    async () => {
      const existingProducts = await database.products.toArray();
      const maxSort = existingProducts.reduce((max, p) => Math.max(max, p.sortOrder), -1);

      const product: Product = {
        id: generateId(),
        name,
        artId: params.artId,
        ...(validatedImageDataUrl ? { imageDataUrl: validatedImageDataUrl } : {}),
        priceCentavos: params.priceCentavos,
        active: true,
        sortOrder: maxSort + 1,
        createdAt: now
      };

      await ensureBusinessDay(database, params.businessDate, now);
      await database.products.add(product);
      await database.stockMovements.add({
        id: generateId(),
        businessDate: params.businessDate,
        productId: product.id,
        type: 'opening',
        qty: params.openingPacks,
        source: 'manual',
        createdAt: now
      });
      await touchBackupMeta(database, now);
      return product;
    }
  );
}

export async function updateProduct(
  params: {
    id: string;
    name: string;
    artId: PackArtId;
    imageDataUrl?: string | null;
    priceCentavos: number;
  },
  database: KwentaDatabase = db
): Promise<Product> {
  const name = params.name.trim();
  if (!name) {
    throw new Error('Product name is required');
  }
  assertPositiveInt(params.priceCentavos, 'Product price');
  if (
    params.imageDataUrl !== undefined &&
    params.imageDataUrl !== null &&
    params.imageDataUrl !== '' &&
    !isValidProductImageDataUrl(params.imageDataUrl)
  ) {
    throw new Error('Invalid product image data URL');
  }
  const now = new Date().toISOString();

  return database.transaction('rw', [database.products, database.backupMeta], async () => {
    const existing = await database.products.get(params.id);
    if (!existing) {
      throw new Error('Product not found');
    }

    const updated: Product = {
      ...existing,
      name,
      artId: params.artId,
      priceCentavos: params.priceCentavos
    };

    if (params.imageDataUrl === null || params.imageDataUrl === '') {
      delete updated.imageDataUrl;
    } else if (params.imageDataUrl !== undefined) {
      updated.imageDataUrl = params.imageDataUrl;
    }

    await database.products.put(updated);
    await touchBackupMeta(database, now);
    return updated;
  });
}

export async function archiveProduct(id: string, database: KwentaDatabase = db): Promise<void> {
  const now = new Date().toISOString();
  await database.transaction('rw', [database.products, database.backupMeta], async () => {
    const existing = await database.products.get(id);
    if (!existing) {
      throw new Error('Product not found');
    }
    await database.products.put({ ...existing, active: false });
    await touchBackupMeta(database, now);
  });
}

export async function restockProduct(
  params: {
    businessDate: string;
    productId: string;
    qty: number;
    puhunanCentavos?: number;
    puhunanNote?: string;
  },
  database: KwentaDatabase = db
): Promise<void> {
  assertDateKey(params.businessDate);
  assertPositiveInt(params.qty, 'Restock quantity');
  if (params.puhunanCentavos !== undefined) {
    assertNonNegativeInt(params.puhunanCentavos, 'Puhunan amount');
  }
  const now = new Date().toISOString();
  const trimmedNote = params.puhunanNote?.trim();

  await database.transaction(
    'rw',
    [
      database.products,
      database.stockMovements,
      database.puhunanEntries,
      database.businessDays,
      database.backupMeta
    ],
    async () => {
      const product = await database.products.get(params.productId);
      if (!product) {
        throw new Error('Product not found');
      }

      await ensureBusinessDay(database, params.businessDate, now);

      await database.stockMovements.add({
        id: generateId(),
        businessDate: params.businessDate,
        productId: product.id,
        type: 'restock',
        qty: params.qty,
        source: 'manual',
        createdAt: now
      });

      if (params.puhunanCentavos && params.puhunanCentavos > 0) {
        await database.puhunanEntries.add({
          id: generateId(),
          businessDate: params.businessDate,
          amountCentavos: params.puhunanCentavos,
          ...(trimmedNote ? { note: trimmedNote } : {}),
          createdAt: now
        });
      }

      await touchBackupMeta(database, now);
    }
  );
}

export async function commitClosingCount(
  params: { businessDate: string; inputs: ClosingProductInput[] },
  database: KwentaDatabase = db
): Promise<ClosingEvaluation> {
  assertDateKey(params.businessDate);
  const now = new Date().toISOString();

  return database.transaction(
    'rw',
    [
      database.products,
      database.businessDays,
      database.stockMovements,
      database.sales,
      database.puhunanEntries,
      database.expenses,
      database.dailyClosings,
      database.backupMeta
    ],
    async () => {
      const [
        allProducts,
        businessDay,
        dayMovements,
        daySales,
        dayPuhunan,
        dayExpenses,
        existingClosing
      ] = await Promise.all([
        database.products.orderBy('sortOrder').toArray(),
        database.businessDays.get(params.businessDate),
        database.stockMovements.where('businessDate').equals(params.businessDate).toArray(),
        database.sales.where('businessDate').equals(params.businessDate).toArray(),
        database.puhunanEntries.where('businessDate').equals(params.businessDate).toArray(),
        database.expenses.where('businessDate').equals(params.businessDate).toArray(),
        database.dailyClosings.get(params.businessDate)
      ]);

      const activeProducts = allProducts.filter((p) => p.active);

      const snapshot = computeDaySnapshot({
        businessDate: params.businessDate,
        isClosed: businessDay?.status === 'closed',
        products: activeProducts,
        stockMovements: dayMovements,
        sales: daySales,
        puhunanEntries: dayPuhunan,
        expenses: dayExpenses,
        dailyClosing: existingClosing
      });

      const evaluation = validateAndComputeClosing(snapshot, params.inputs);
      if (!evaluation.valid) {
        const detail = evaluation.errors
          .map((e) => `${e.productName}: ${e.code}`)
          .join('; ');
        throw new Error(`Invalid closing count: ${detail}`);
      }

      // Remove prior closing adjustments so re-confirming is 100% idempotent
      const priorClosingMovementIds = dayMovements
        .filter((m) => m.source === 'closing')
        .map((m) => m.id);
      const priorInferredSaleIds = daySales
        .filter((s) => s.source === 'closing_inferred')
        .map((s) => s.id);

      if (priorClosingMovementIds.length > 0) {
        await database.stockMovements.bulkDelete(priorClosingMovementIds);
      }
      if (priorInferredSaleIds.length > 0) {
        await database.sales.bulkDelete(priorInferredSaleIds);
      }

      const newMovements: StockMovement[] = [];
      const newInferredSales: SaleRecord[] = [];
      const closingRows: DailyClosingRow[] = [];

      for (const row of evaluation.rows) {
        if (row.closingAdd > 0) {
          newMovements.push({
            id: generateId(),
            businessDate: params.businessDate,
            productId: row.product.id,
            type: 'restock',
            qty: row.closingAdd,
            source: 'closing',
            createdAt: now
          });
        }
        if (row.closingWaste > 0) {
          newMovements.push({
            id: generateId(),
            businessDate: params.businessDate,
            productId: row.product.id,
            type: 'spoilage',
            qty: row.closingWaste,
            source: 'closing',
            createdAt: now
          });
        }
        if (row.inferredPacksSold > 0) {
          newInferredSales.push({
            id: generateId(),
            businessDate: params.businessDate,
            productId: row.product.id,
            productNameSnapshot: row.product.name,
            qty: row.inferredPacksSold,
            unitPriceCentavos: row.product.priceCentavos,
            source: 'closing_inferred',
            createdAt: now
          });
        }

        closingRows.push({
          productId: row.product.id,
          productNameSnapshot: row.product.name,
          openingPacks: row.openingPacks,
          restockedPacks: row.totalRestocked,
          spoiledPacks: row.totalSpoiled,
          loggedPacks: row.loggedPacksSold,
          inferredPacks: row.inferredPacksSold,
          totalSoldPacks: row.totalPacksSold,
          expectedLeft: row.expectedLeft,
          actualLeft: row.actualLeft,
          unitPriceCentavos: row.product.priceCentavos
        });
      }

      if (newMovements.length > 0) {
        await database.stockMovements.bulkAdd(newMovements);
      }
      if (newInferredSales.length > 0) {
        await database.sales.bulkAdd(newInferredSales);
      }

      const closingRecord: DailyClosing = {
        businessDate: params.businessDate,
        closedAt: now,
        rows: closingRows
      };
      await database.dailyClosings.put(closingRecord);

      await database.businessDays.put({
        businessDate: params.businessDate,
        status: 'closed',
        openedAt: businessDay?.openedAt ?? now,
        closedAt: now
      });

      await touchBackupMeta(database, now);
      return evaluation;
    }
  );
}

export async function reopenClosingCount(
  businessDate: string,
  database: KwentaDatabase = db
): Promise<void> {
  assertDateKey(businessDate);
  const now = new Date().toISOString();

  await database.transaction('rw', [database.businessDays, database.backupMeta], async () => {
    const existing = await database.businessDays.get(businessDate);
    await database.businessDays.put({
      businessDate,
      status: 'open',
      openedAt: existing?.openedAt ?? now
    });
    await touchBackupMeta(database, now);
  });
}

export async function startNextBusinessDay(
  params: { fromDate: string; toDate: string },
  database: KwentaDatabase = db
): Promise<void> {
  assertDateKey(params.fromDate);
  assertDateKey(params.toDate);
  const now = new Date().toISOString();

  await database.transaction(
    'rw',
    [
      database.preferences,
      database.products,
      database.businessDays,
      database.stockMovements,
      database.sales,
      database.puhunanEntries,
      database.expenses,
      database.dailyClosings,
      database.backupMeta
    ],
    async () => {
      const prefs = await database.preferences.get('default');
      if (!prefs) {
        throw new Error('Shop is not initialized');
      }

      const [
        allProducts,
        fromDay,
        toDay,
        fromMovements,
        toMovements,
        fromSales,
        fromPuhunan,
        fromExpenses,
        fromClosing
      ] = await Promise.all([
        database.products.orderBy('sortOrder').toArray(),
        database.businessDays.get(params.fromDate),
        database.businessDays.get(params.toDate),
        database.stockMovements.where('businessDate').equals(params.fromDate).toArray(),
        database.stockMovements.where('businessDate').equals(params.toDate).toArray(),
        database.sales.where('businessDate').equals(params.fromDate).toArray(),
        database.puhunanEntries.where('businessDate').equals(params.fromDate).toArray(),
        database.expenses.where('businessDate').equals(params.fromDate).toArray(),
        database.dailyClosings.get(params.fromDate)
      ]);

      const activeProducts = allProducts.filter((p) => p.active);
      const isClosed = fromDay?.status === 'closed';

      const fromSnapshot = computeDaySnapshot({
        businessDate: params.fromDate,
        isClosed,
        products: activeProducts,
        stockMovements: fromMovements,
        sales: fromSales,
        puhunanEntries: fromPuhunan,
        expenses: fromExpenses,
        dailyClosing: fromClosing
      });

      await database.businessDays.put({
        businessDate: params.toDate,
        status: toDay?.status ?? 'open',
        openedAt: toDay?.openedAt ?? now,
        ...(toDay?.closedAt ? { closedAt: toDay.closedAt } : {})
      });

      await database.preferences.put({
        ...prefs,
        activeBusinessDate: params.toDate,
        updatedAt: now
      });

      const existingOpeningProductIds = new Set(
        toMovements
          .filter((m) => m.type === 'opening' && !m.voidedAt)
          .map((m) => m.productId)
      );

      const carryMovements: StockMovement[] = [];
      for (const summary of fromSnapshot.products) {
        if (existingOpeningProductIds.has(summary.product.id)) continue;
        const carryQty = Math.max(0, isClosed ? summary.actualLeft : summary.expectedLeft);
        carryMovements.push({
          id: generateId(),
          businessDate: params.toDate,
          productId: summary.product.id,
          type: 'opening',
          qty: carryQty,
          source: 'carryover',
          createdAt: now
        });
      }

      if (carryMovements.length > 0) {
        await database.stockMovements.bulkAdd(carryMovements);
      }

      await touchBackupMeta(database, now);
    }
  );
}

export async function exportBackupFile(
  database: KwentaDatabase = db
): Promise<{ filename: string; content: string; hash: string }> {
  const now = new Date().toISOString();

  return database.transaction(
    'rw',
    [
      database.preferences,
      database.products,
      database.businessDays,
      database.stockMovements,
      database.sales,
      database.puhunanEntries,
      database.expenses,
      database.dailyClosings,
      database.backupMeta
    ],
    async () => {
      const tables = await readOrderedShopTables(database);
      if (!tables.preferences) {
        throw new Error('Shop is not initialized');
      }

      const dump: ShopDataDump = {
        preferences: tables.preferences,
        products: tables.products,
        businessDays: tables.businessDays,
        stockMovements: tables.stockMovements,
        sales: tables.sales,
        puhunanEntries: tables.puhunanEntries,
        expenses: tables.expenses,
        dailyClosings: tables.dailyClosings
      };

      const hash = computeDataHash(dump);
      const content = serializeBackup(dump, now);
      const filename = `kwenta-${slugifyShopName(tables.preferences.shopName)}-${tables.preferences.activeBusinessDate}.kwenta`;

      const existingMeta = await database.backupMeta.get('default');
      await database.backupMeta.put({
        id: 'default',
        lastBackupAt: now,
        lastBackupFilename: filename,
        lastBackupDataHash: hash,
        lastModifiedAt: existingMeta?.lastModifiedAt ?? now
      });

      return { filename, content, hash };
    }
  );
}

export async function applyBackupRestore(
  backup: KwentaBackupFileV1,
  database: KwentaDatabase = db
): Promise<ShopStateBundle> {
  const now = new Date().toISOString();

  await database.transaction('rw', allTables(database), async () => {
    const current = await readOrderedShopTables(database);
    if (current.preferences && current.preferences.onboarded) {
      const currentDump: ShopDataDump = {
        preferences: current.preferences,
        products: current.products,
        businessDays: current.businessDays,
        stockMovements: current.stockMovements,
        sales: current.sales,
        puhunanEntries: current.puhunanEntries,
        expenses: current.expenses,
        dailyClosings: current.dailyClosings
      };
      await database.restoreUndo.put({
        id: 'default',
        savedAt: now,
        dump: currentDump
      });
    }

    await clearShopDataTables(database);

    const restoredPrefs: ShopPreferences = {
      ...backup.data.preferences,
      id: 'default',
      isDemo: false,
      onboarded: true,
      updatedAt: now
    };

    await database.preferences.put(restoredPrefs);
    if (backup.data.products.length > 0) {
      await database.products.bulkPut(backup.data.products);
    }
    if (backup.data.businessDays.length > 0) {
      await database.businessDays.bulkPut(backup.data.businessDays);
    }
    if (backup.data.stockMovements.length > 0) {
      await database.stockMovements.bulkPut(backup.data.stockMovements);
    }
    if (backup.data.sales.length > 0) {
      await database.sales.bulkPut(backup.data.sales);
    }
    if (backup.data.puhunanEntries.length > 0) {
      await database.puhunanEntries.bulkPut(backup.data.puhunanEntries);
    }
    if (backup.data.expenses.length > 0) {
      await database.expenses.bulkPut(backup.data.expenses);
    }
    if (backup.data.dailyClosings.length > 0) {
      await database.dailyClosings.bulkPut(backup.data.dailyClosings);
    }

    const restoredTables = await readOrderedShopTables(database);
    const restoredHash = restoredTables.preferences
      ? computeDataHash({
          preferences: restoredTables.preferences,
          products: restoredTables.products,
          businessDays: restoredTables.businessDays,
          stockMovements: restoredTables.stockMovements,
          sales: restoredTables.sales,
          puhunanEntries: restoredTables.puhunanEntries,
          expenses: restoredTables.expenses,
          dailyClosings: restoredTables.dailyClosings
        })
      : undefined;

    await database.backupMeta.put({
      id: 'default',
      lastBackupAt: backup.exportedAt,
      lastBackupDataHash: restoredHash,
      lastModifiedAt: now
    });
  });

  return loadAppState(database);
}

export async function undoLastRestore(database: KwentaDatabase = db): Promise<ShopStateBundle> {
  const now = new Date().toISOString();

  await database.transaction('rw', allTables(database), async () => {
    const undoRecord = await database.restoreUndo.get('default');
    if (!undoRecord) {
      throw new Error('No restore snapshot available to undo');
    }

    const { dump } = undoRecord;
    await clearShopDataTables(database);

    await database.preferences.put({
      ...dump.preferences,
      updatedAt: now
    });
    if (dump.products.length > 0) await database.products.bulkPut(dump.products);
    if (dump.businessDays.length > 0) await database.businessDays.bulkPut(dump.businessDays);
    if (dump.stockMovements.length > 0) await database.stockMovements.bulkPut(dump.stockMovements);
    if (dump.sales.length > 0) await database.sales.bulkPut(dump.sales);
    if (dump.puhunanEntries.length > 0) await database.puhunanEntries.bulkPut(dump.puhunanEntries);
    if (dump.expenses.length > 0) await database.expenses.bulkPut(dump.expenses);
    if (dump.dailyClosings.length > 0) await database.dailyClosings.bulkPut(dump.dailyClosings);

    await database.restoreUndo.delete('default');
    await touchBackupMeta(database, now);
  });

  return loadAppState(database);
}
