export type Language = 'fil' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';
export type TextSize = 'standard' | 'large';
export type ProductViewMode = 'grid' | 'list';
export type PackArtId = 'banana' | 'crisps' | 'sweets' | 'pack';
export type ExpenseCategory = 'transport' | 'packaging' | 'food' | 'other';

export interface ShopPreferences {
  id: 'default';
  shopName: string;
  language: Language;
  theme: ThemeMode;
  textSize: TextSize;
  productView: ProductViewMode;
  onboarded: boolean;
  isDemo: boolean;
  activeBusinessDate: string; // YYYY-MM-DD in Asia/Manila
  updatedAt: string;
}

export interface Product {
  id: string;
  name: string;
  artId: PackArtId;
  imageDataUrl?: string;
  priceCentavos: number; // integer > 0
  active: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface BusinessDay {
  businessDate: string; // YYYY-MM-DD (Asia/Manila)
  status: 'open' | 'closed';
  openedAt: string;
  closedAt?: string;
}

export interface StockMovement {
  id: string;
  businessDate: string;
  productId: string;
  type: 'opening' | 'restock' | 'spoilage';
  qty: number; // non-negative integer
  source: 'manual' | 'closing' | 'carryover';
  createdAt: string;
  voidedAt?: string;
}

export interface SaleRecord {
  id: string;
  businessDate: string;
  productId: string;
  productNameSnapshot: string;
  qty: number; // positive integer
  unitPriceCentavos: number; // positive integer snapshot
  source: 'logged' | 'closing_inferred';
  createdAt: string;
  voidedAt?: string;
}

export interface PuhunanRecord {
  id: string;
  businessDate: string;
  amountCentavos: number; // positive integer
  note?: string;
  createdAt: string;
  voidedAt?: string;
}

export interface ExpenseRecord {
  id: string;
  businessDate: string;
  category: ExpenseCategory;
  amountCentavos: number; // positive integer
  note?: string;
  createdAt: string;
  voidedAt?: string;
}

export interface DailyClosingRow {
  productId: string;
  productNameSnapshot: string;
  openingPacks: number;
  restockedPacks: number;
  spoiledPacks: number;
  loggedPacks: number;
  inferredPacks: number;
  totalSoldPacks: number;
  expectedLeft: number;
  actualLeft: number;
  unitPriceCentavos: number;
}

export interface DailyClosing {
  businessDate: string;
  closedAt: string;
  rows: DailyClosingRow[];
}

export interface BackupMetadata {
  id: 'default';
  lastBackupAt?: string;
  lastBackupFilename?: string;
  lastBackupDataHash?: string;
  lastModifiedAt: string;
}

export interface ProductDaySummary {
  product: Product;
  openingPacks: number;
  manualRestocked: number;
  closingRestocked: number;
  totalRestocked: number;
  manualSpoiled: number;
  closingSpoiled: number;
  totalSpoiled: number;
  availablePacks: number;
  loggedPacksSold: number;
  inferredPacksSold: number;
  totalPacksSold: number;
  expectedLeft: number;
  actualLeft: number;
  loggedSalesCentavos: number;
  inferredSalesCentavos: number;
  totalSalesCentavos: number;
}

export interface DaySnapshot {
  businessDate: string;
  isClosed: boolean;
  products: ProductDaySummary[];
  loggedPacksSold: number;
  inferredPacksSold: number;
  totalPacksSold: number;
  loggedSalesCentavos: number;
  inferredSalesCentavos: number;
  totalSalesCentavos: number;
  totalPuhunanCentavos: number;
  totalExpensesCentavos: number;
  totalSpoiledPacks: number;
  profitCentavos: number;
  totalRemainingPacks: number;
}

export interface ClosingProductInput {
  productId: string;
  actualLeft: number;
  closingAdd: number;
  closingWaste: number;
}

export interface ClosingProductError {
  productId: string;
  productName: string;
  code: 'invalid_number' | 'spoilage_exceeds_stock' | 'actual_exceeds_expected';
  discrepancyPacks?: number;
}

export interface ClosingPreviewRow {
  product: Product;
  openingPacks: number;
  manualRestocked: number;
  closingAdd: number;
  totalRestocked: number;
  manualSpoiled: number;
  closingWaste: number;
  totalSpoiled: number;
  availablePacks: number;
  loggedPacksSold: number;
  expectedLeft: number;
  actualLeft: number;
  inferredPacksSold: number;
  totalPacksSold: number;
  loggedSalesCentavos: number;
  inferredSalesCentavos: number;
  totalSalesCentavos: number;
  nextOpeningPacks: number;
}

export interface ClosingEvaluation {
  valid: boolean;
  errors: ClosingProductError[];
  rows: ClosingPreviewRow[];
  loggedPacksSold: number;
  inferredPacksSold: number;
  totalPacksSold: number;
  loggedSalesCentavos: number;
  inferredSalesCentavos: number;
  totalSalesCentavos: number;
  totalPuhunanCentavos: number;
  totalExpensesCentavos: number;
  totalSpoiledPacks: number;
  profitCentavos: number;
  nextOpeningTotalPacks: number;
}

export interface ReportBar {
  startDate: string;
  endDate: string;
  label: string;
  profitCentavos: number;
  salesCentavos: number;
  packsSold: number;
}

export interface BestSellerRow {
  productId: string;
  productName: string;
  artId: PackArtId;
  imageDataUrl?: string;
  packsSold: number;
  salesCentavos: number;
}

export interface ReportPeriodData {
  span: 1 | 7 | 30;
  startDate: string;
  endDate: string;
  totalPacksSold: number;
  totalSalesCentavos: number;
  totalPuhunanCentavos: number;
  totalExpensesCentavos: number;
  totalSpoiledPacks: number;
  profitCentavos: number;
  bars: ReportBar[];
  bestSellers: BestSellerRow[];
  dailyRows: Array<{
    businessDate: string;
    packsSold: number;
    salesCentavos: number;
    puhunanCentavos: number;
    expensesCentavos: number;
    spoiledPacks: number;
    profitCentavos: number;
  }>;
}

export interface ShopDataDump {
  preferences: ShopPreferences;
  products: Product[];
  businessDays: BusinessDay[];
  stockMovements: StockMovement[];
  sales: SaleRecord[];
  puhunanEntries: PuhunanRecord[];
  expenses: ExpenseRecord[];
  dailyClosings: DailyClosing[];
}

export interface KwentaBackupFileV1 {
  format: 'kwenta-backup';
  version: 1;
  exportedAt: string;
  puhunanMode: 'overall';
  data: ShopDataDump;
}
