import Dexie, { type Table } from 'dexie';
import type {
  BackupMetadata,
  BusinessDay,
  DailyClosing,
  ExpenseRecord,
  Product,
  PuhunanRecord,
  SaleRecord,
  ShopDataDump,
  ShopPreferences,
  StockMovement
} from '../domain/types';

export interface RestoreUndoRecord {
  id: 'default';
  savedAt: string;
  dump: ShopDataDump;
}

export class KwentaDatabase extends Dexie {
  preferences!: Table<ShopPreferences, 'default'>;
  products!: Table<Product, string>;
  businessDays!: Table<BusinessDay, string>;
  stockMovements!: Table<StockMovement, string>;
  sales!: Table<SaleRecord, string>;
  puhunanEntries!: Table<PuhunanRecord, string>;
  expenses!: Table<ExpenseRecord, string>;
  dailyClosings!: Table<DailyClosing, string>;
  backupMeta!: Table<BackupMetadata, 'default'>;
  restoreUndo!: Table<RestoreUndoRecord, 'default'>;

  constructor(name = 'KwentaDB') {
    super(name);
    this.version(1).stores({
      preferences: '&id',
      products: '&id, sortOrder, active',
      businessDays: '&businessDate, status',
      stockMovements: '&id, businessDate, productId, [businessDate+productId], source',
      sales: '&id, businessDate, productId, [businessDate+productId], source',
      puhunanEntries: '&id, businessDate',
      expenses: '&id, businessDate, category',
      dailyClosings: '&businessDate',
      backupMeta: '&id',
      restoreUndo: '&id'
    });
  }
}

export const db = new KwentaDatabase();
