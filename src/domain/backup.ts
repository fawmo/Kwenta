import { isValidDateKey } from './calendar';
import { isValidProductImageDataUrl } from './imageUpload';
import type {
  ExpenseCategory,
  KwentaBackupFileV1,
  Language,
  PackArtId,
  ReportPeriodData,
  ShopDataDump
} from './types';

export const KWENTA_BACKUP_VERSION = 1 as const;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024; // 5 MB limit

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_ARTS = new Set<PackArtId>(['banana', 'crisps', 'sweets', 'pack']);
const VALID_CATEGORIES = new Set<ExpenseCategory>(['transport', 'packaging', 'food', 'other']);
const VALID_LANGS = new Set(['fil', 'en']);
const VALID_THEMES = new Set(['system', 'light', 'dark']);
const VALID_TEXT_SIZES = new Set(['standard', 'large']);
const VALID_VIEWS = new Set(['grid', 'list']);

export type BackupParseResult =
  | { ok: true; backup: KwentaBackupFileV1 }
  | { ok: false; errorCode: 'too_large' | 'invalid_json' | 'unsafe_keys' | 'invalid_schema' };

export function computeDataHash(data: ShopDataDump): string {
  const payload = JSON.stringify({
    shop: data.preferences.shopName,
    activeBusinessDate: data.preferences.activeBusinessDate,
    products: data.products,
    businessDays: data.businessDays,
    stockMovements: data.stockMovements,
    sales: data.sales,
    puhunanEntries: data.puhunanEntries,
    expenses: data.expenses,
    dailyClosings: data.dailyClosings
  });
  // Fast deterministic FNV-1a 32-bit digest for local change detection (non-cryptographic)
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function serializeBackup(data: ShopDataDump, exportedAt: string = new Date().toISOString()): string {
  const file: KwentaBackupFileV1 = {
    format: 'kwenta-backup',
    version: KWENTA_BACKUP_VERSION,
    exportedAt,
    puhunanMode: 'overall',
    data: {
      ...data,
      preferences: {
        ...data.preferences,
        isDemo: false
      }
    }
  };
  return JSON.stringify(file, null, 2);
}

function hasForbiddenKeys(value: unknown, depth = 0): boolean {
  if (depth > 30 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeys(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenKeys((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function isNonEmptyString(v: unknown, maxLen = 200): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

function isOptionalString(v: unknown, maxLen = 300): v is string | undefined {
  return v === undefined || (typeof v === 'string' && v.length <= maxLen);
}

function isNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000_000;
}

function isPosInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 1_000_000_000;
}

export function parseAndValidateBackup(rawText: string, byteSize?: number): BackupParseResult {
  const size = byteSize ?? new TextEncoder().encode(rawText).byteLength;
  if (size > MAX_BACKUP_BYTES) {
    return { ok: false, errorCode: 'too_large' };
  }

  let unsafeKeyFound = false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText, (key, value) => {
      if (FORBIDDEN_KEYS.has(key)) {
        unsafeKeyFound = true;
      }
      return value;
    });
  } catch {
    return { ok: false, errorCode: 'invalid_json' };
  }

  if (unsafeKeyFound || hasForbiddenKeys(parsed)) {
    return { ok: false, errorCode: 'unsafe_keys' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errorCode: 'invalid_schema' };
  }

  const root = parsed as Record<string, unknown>;
  if (
    root.format !== 'kwenta-backup' ||
    root.version !== KWENTA_BACKUP_VERSION ||
    typeof root.exportedAt !== 'string' ||
    !root.data ||
    typeof root.data !== 'object' ||
    Array.isArray(root.data)
  ) {
    return { ok: false, errorCode: 'invalid_schema' };
  }

  const data = root.data as Record<string, unknown>;
  const prefs = data.preferences as Record<string, unknown> | undefined;
  if (
    !prefs ||
    typeof prefs !== 'object' ||
    Array.isArray(prefs) ||
    prefs.id !== 'default' ||
    !isNonEmptyString(prefs.shopName, 120) ||
    !VALID_LANGS.has(String(prefs.language)) ||
    !VALID_THEMES.has(String(prefs.theme)) ||
    !VALID_TEXT_SIZES.has(String(prefs.textSize)) ||
    !VALID_VIEWS.has(String(prefs.productView)) ||
    typeof prefs.onboarded !== 'boolean' ||
    !isValidDateKey(String(prefs.activeBusinessDate))
  ) {
    return { ok: false, errorCode: 'invalid_schema' };
  }

  if (
    !Array.isArray(data.products) ||
    !Array.isArray(data.businessDays) ||
    !Array.isArray(data.stockMovements) ||
    !Array.isArray(data.sales) ||
    !Array.isArray(data.puhunanEntries) ||
    !Array.isArray(data.expenses) ||
    !Array.isArray(data.dailyClosings)
  ) {
    return { ok: false, errorCode: 'invalid_schema' };
  }

  const productIds = new Set<string>();
  for (const p of data.products) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return { ok: false, errorCode: 'invalid_schema' };
    const row = p as Record<string, unknown>;
    if (
      !isNonEmptyString(row.id, 80) ||
      !isNonEmptyString(row.name, 120) ||
      !VALID_ARTS.has(row.artId as PackArtId) ||
      !(row.imageDataUrl === undefined || isValidProductImageDataUrl(row.imageDataUrl)) ||
      !isPosInt(row.priceCentavos) ||
      typeof row.active !== 'boolean' ||
      !isNonNegInt(row.sortOrder) ||
      typeof row.createdAt !== 'string'
    ) {
      return { ok: false, errorCode: 'invalid_schema' };
    }
    productIds.add(row.id);
  }

  for (const d of data.businessDays) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, errorCode: 'invalid_schema' };
    const row = d as Record<string, unknown>;
    if (
      !isValidDateKey(String(row.businessDate)) ||
      (row.status !== 'open' && row.status !== 'closed') ||
      typeof row.openedAt !== 'string'
    ) {
      return { ok: false, errorCode: 'invalid_schema' };
    }
  }

  for (const m of data.stockMovements) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return { ok: false, errorCode: 'invalid_schema' };
    const row = m as Record<string, unknown>;
    if (
      !isNonEmptyString(row.id, 80) ||
      !isValidDateKey(String(row.businessDate)) ||
      !isNonEmptyString(row.productId, 80) ||
      !productIds.has(row.productId) ||
      (row.type !== 'opening' && row.type !== 'restock' && row.type !== 'spoilage') ||
      !isNonNegInt(row.qty) ||
      (row.source !== 'manual' && row.source !== 'closing' && row.source !== 'carryover') ||
      typeof row.createdAt !== 'string'
    ) {
      return { ok: false, errorCode: 'invalid_schema' };
    }
  }

  for (const s of data.sales) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return { ok: false, errorCode: 'invalid_schema' };
    const row = s as Record<string, unknown>;
    if (
      !isNonEmptyString(row.id, 80) ||
      !isValidDateKey(String(row.businessDate)) ||
      !isNonEmptyString(row.productId, 80) ||
      !isNonEmptyString(row.productNameSnapshot, 120) ||
      !isPosInt(row.qty) ||
      !isPosInt(row.unitPriceCentavos) ||
      (row.source !== 'logged' && row.source !== 'closing_inferred') ||
      typeof row.createdAt !== 'string'
    ) {
      return { ok: false, errorCode: 'invalid_schema' };
    }
  }

  for (const p of data.puhunanEntries) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return { ok: false, errorCode: 'invalid_schema' };
    const row = p as Record<string, unknown>;
    if (
      !isNonEmptyString(row.id, 80) ||
      !isValidDateKey(String(row.businessDate)) ||
      !isPosInt(row.amountCentavos) ||
      !isOptionalString(row.note, 200) ||
      typeof row.createdAt !== 'string'
    ) {
      return { ok: false, errorCode: 'invalid_schema' };
    }
  }

  for (const e of data.expenses) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return { ok: false, errorCode: 'invalid_schema' };
    const row = e as Record<string, unknown>;
    if (
      !isNonEmptyString(row.id, 80) ||
      !isValidDateKey(String(row.businessDate)) ||
      !VALID_CATEGORIES.has(row.category as ExpenseCategory) ||
      !isPosInt(row.amountCentavos) ||
      !isOptionalString(row.note, 200) ||
      typeof row.createdAt !== 'string'
    ) {
      return { ok: false, errorCode: 'invalid_schema' };
    }
  }

  for (const c of data.dailyClosings) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return { ok: false, errorCode: 'invalid_schema' };
    const row = c as Record<string, unknown>;
    if (
      !isValidDateKey(String(row.businessDate)) ||
      typeof row.closedAt !== 'string' ||
      !Array.isArray(row.rows)
    ) {
      return { ok: false, errorCode: 'invalid_schema' };
    }
  }

  return { ok: true, backup: parsed as KwentaBackupFileV1 };
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel/Sheets) and applies RFC 4180 quoting.
 */
export function escapeCsvCell(raw: string | number): string {
  let str = String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function centavosToDecimal(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

export function serializeReportCsv(report: ReportPeriodData, shopName: string, lang: Language): string {
  const header =
    lang === 'fil'
      ? ['Petsa', 'Tindahan', 'Nabentang Packs', 'Benta (PHP)', 'Puhunan (PHP)', 'Iba pang Gastos (PHP)', 'Nasira (Packs)', 'Kita (PHP)']
      : ['Date', 'Shop', 'Packs Sold', 'Sales (PHP)', 'Capital / Puhunan (PHP)', 'Other Expenses (PHP)', 'Spoiled (Packs)', 'Profit (PHP)'];

  const lines: string[] = [header.map(escapeCsvCell).join(',')];

  for (const row of report.dailyRows) {
    lines.push(
      [
        row.businessDate,
        shopName,
        row.packsSold,
        centavosToDecimal(row.salesCentavos),
        centavosToDecimal(row.puhunanCentavos),
        centavosToDecimal(row.expensesCentavos),
        row.spoiledPacks,
        centavosToDecimal(row.profitCentavos)
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const totalLabel = lang === 'fil' ? 'KABUUAN' : 'TOTAL';
  lines.push(
    [
      totalLabel,
      shopName,
      report.totalPacksSold,
      centavosToDecimal(report.totalSalesCentavos),
      centavosToDecimal(report.totalPuhunanCentavos),
      centavosToDecimal(report.totalExpensesCentavos),
      report.totalSpoiledPacks,
      centavosToDecimal(report.profitCentavos)
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return lines.join('\r\n') + '\r\n';
}
