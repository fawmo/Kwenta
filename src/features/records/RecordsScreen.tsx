import { useMemo, useState } from 'react';
import {
  restoreExpense,
  restorePuhunan,
  restoreSale,
  voidExpense,
  voidPuhunan,
  voidSale,
  type ShopStateBundle,
} from '../../db/repository';
import { PackArt } from '../../design/artwork';
import {
  BottomSheet,
  Button,
  ScallopedReceipt,
  UndoBanner,
} from '../../design/components';
import { Icon } from '../../design/icons';
import { formatDateWithWeekday } from '../../domain/calendar';
import { formatPeso } from '../../domain/money';
import type {
  DaySnapshot,
  ExpenseCategory,
  Language,
  PackArtId,
  Product,
} from '../../domain/types';
import { EXPENSE_CATEGORIES, formatUnits, t } from '../../i18n/copy';

export interface RecordsScreenProps {
  bundle: ShopStateBundle;
  snapshot: DaySnapshot;
  lang: Language;
  onRefresh: () => Promise<void>;
  onAnnounce: (msg: string) => void;
  onOpenReports: () => void;
  onGoToToday: () => void;
}

type RecordFilter = 'all' | 'sales' | 'puhunan' | 'expenses';

type UnifiedEntry =
  | {
      kind: 'sale';
      id: string;
      createdAt: string;
      productId: string;
      productName: string;
      artId: PackArtId;
      qty: number;
      unitPriceCentavos: number;
      totalCentavos: number;
      source: 'logged' | 'closing_inferred';
    }
  | {
      kind: 'puhunan';
      id: string;
      createdAt: string;
      amountCentavos: number;
      note?: string;
    }
  | {
      kind: 'expense';
      id: string;
      createdAt: string;
      category: ExpenseCategory;
      amountCentavos: number;
      note?: string;
    };

interface VoidedEntryState {
  kind: 'sale' | 'puhunan' | 'expense';
  id: string;
  label: string;
}

function formatManilaTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return '';
  }
}

export function RecordsScreen({
  bundle,
  snapshot,
  lang,
  onRefresh,
  onAnnounce,
  onOpenReports,
  onGoToToday,
}: RecordsScreenProps) {
  const [filter, setFilter] = useState<RecordFilter>('all');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [voidedEntry, setVoidedEntry] = useState<VoidedEntryState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of bundle.products) {
      map.set(p.id, p);
    }
    return map;
  }, [bundle.products]);

  const categoryById = useMemo(() => {
    const map = new Map(EXPENSE_CATEGORIES.map((c) => [c.id, c]));
    return map;
  }, []);

  const entries = useMemo<UnifiedEntry[]>(() => {
    const list: UnifiedEntry[] = [];

    for (const s of bundle.sales) {
      if (s.businessDate !== snapshot.businessDate || s.voidedAt) continue;
      list.push({
        kind: 'sale',
        id: s.id,
        createdAt: s.createdAt,
        productId: s.productId,
        productName: s.productNameSnapshot,
        artId: productById.get(s.productId)?.artId ?? 'pack',
        qty: s.qty,
        unitPriceCentavos: s.unitPriceCentavos,
        totalCentavos: s.qty * s.unitPriceCentavos,
        source: s.source,
      });
    }

    for (const p of bundle.puhunanEntries) {
      if (p.businessDate !== snapshot.businessDate || p.voidedAt) continue;
      list.push({
        kind: 'puhunan',
        id: p.id,
        createdAt: p.createdAt,
        amountCentavos: p.amountCentavos,
        note: p.note,
      });
    }

    for (const e of bundle.expenses) {
      if (e.businessDate !== snapshot.businessDate || e.voidedAt) continue;
      list.push({
        kind: 'expense',
        id: e.id,
        createdAt: e.createdAt,
        category: e.category,
        amountCentavos: e.amountCentavos,
        note: e.note,
      });
    }

    list.sort((a, b) => {
      if (a.createdAt !== b.createdAt) {
        return a.createdAt < b.createdAt ? 1 : -1;
      }
      return a.id < b.id ? 1 : -1;
    });

    return list;
  }, [
    bundle.sales,
    bundle.puhunanEntries,
    bundle.expenses,
    snapshot.businessDate,
    productById,
  ]);

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return entries;
    if (filter === 'sales') return entries.filter((e) => e.kind === 'sale');
    if (filter === 'puhunan') return entries.filter((e) => e.kind === 'puhunan');
    return entries.filter((e) => e.kind === 'expense');
  }, [entries, filter]);

  const handleVoid = async (entry: UnifiedEntry) => {
    if (busyId || snapshot.isClosed) return;
    if (entry.kind === 'sale' && entry.source !== 'logged') return;

    setBusyId(entry.id);
    setErrorMsg(null);
    try {
      let label = '';
      if (entry.kind === 'sale') {
        await voidSale(entry.id);
        label = entry.productName;
      } else if (entry.kind === 'puhunan') {
        await voidPuhunan(entry.id);
        label = entry.note || t(lang, 'Puhunan', 'Capital');
      } else {
        await voidExpense(entry.id);
        const cat = categoryById.get(entry.category);
        label = cat ? t(lang, cat.fil, cat.en) : t(lang, 'Gastos', 'Expense');
      }

      await onRefresh();
      setVoidedEntry({ kind: entry.kind, id: entry.id, label });
      onAnnounce(t(lang, 'Inalis ang tala.', 'Entry removed.'));
    } catch {
      setErrorMsg(
        t(
          lang,
          'Hindi maalis ang tala. Pakisubukan muli.',
          'Could not remove the entry. Please try again.'
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async () => {
    if (!voidedEntry || busyId) return;
    setBusyId(voidedEntry.id);
    setErrorMsg(null);
    try {
      if (voidedEntry.kind === 'sale') {
        await restoreSale(voidedEntry.id);
      } else if (voidedEntry.kind === 'puhunan') {
        await restorePuhunan(voidedEntry.id);
      } else {
        await restoreExpense(voidedEntry.id);
      }

      await onRefresh();
      setVoidedEntry(null);
      onAnnounce(t(lang, 'Naibalik ang tala.', 'Entry restored.'));
    } catch {
      setErrorMsg(
        t(
          lang,
          'Hindi maibalik ang tala. Pakisubukan muli.',
          'Could not restore the entry. Please try again.'
        )
      );
    } finally {
      setBusyId(null);
    }
  };

  const emptyMessage = useMemo(() => {
    if (filter === 'sales') {
      return t(lang, 'Wala pang naitalang benta.', 'No sales recorded yet.');
    }
    if (filter === 'puhunan') {
      return t(lang, 'Wala pang naitalang puhunan.', 'No capital recorded yet.');
    }
    if (filter === 'expenses') {
      return t(lang, 'Wala pang naitalang gastos.', 'No expenses recorded yet.');
    }
    return t(
      lang,
      'Wala pang naitalang benta o gastos.',
      'No sales or expenses recorded yet.'
    );
  }, [filter, lang]);

  const filterOptions: Array<{ id: RecordFilter; fil: string; en: string }> = [
    { id: 'all', fil: 'Lahat', en: 'All' },
    { id: 'sales', fil: 'Benta', en: 'Sales' },
    { id: 'puhunan', fil: 'Puhunan', en: 'Capital' },
    { id: 'expenses', fil: 'Gastos', en: 'Expenses' },
  ];

  const isLoss = snapshot.profitCentavos < 0;

  return (
    <div className="kw-stack">
      <div className="kw-section-top">
        <div>
          <h2>{t(lang, 'Talaan', 'Records')}</h2>
          <p className="kw-sub">
            {formatDateWithWeekday(snapshot.businessDate, lang)}
          </p>
        </div>
        <button
          type="button"
          className="kw-soft-action"
          onClick={onOpenReports}
        >
          <Icon name="chart" />
          <span>{t(lang, 'Mga ulat', 'Reports')}</span>
        </button>
      </div>

      <section
        className="kw-card"
        aria-label={t(lang, 'Buod ng araw', 'Daily totals')}
      >
        <div className="kw-receipt-row">
          <span className="kw-sub">{t(lang, 'Benta', 'Sales')}</span>
          <strong className="num kw-text-leaf">
            {formatPeso(snapshot.totalSalesCentavos)}
          </strong>
        </div>
        <div className="kw-receipt-row">
          <span className="kw-sub">{t(lang, 'Puhunan', 'Capital')}</span>
          <strong className="num">
            {formatPeso(snapshot.totalPuhunanCentavos)}
          </strong>
        </div>
        <div className="kw-receipt-row">
          <span className="kw-sub">{t(lang, 'Gastos', 'Expenses')}</span>
          <strong className="num">
            {formatPeso(snapshot.totalExpensesCentavos)}
          </strong>
        </div>
        <Button
          variant="secondary"
          size="sm"
          fullWidth
          onClick={() => setSummaryOpen(true)}
        >
          <Icon name="receipt" />
          <span>{t(lang, 'Tingnan ang buod', 'View summary')}</span>
        </Button>
      </section>

      <div
        className="kw-pills"
        role="group"
        aria-label={t(lang, 'Salain ang mga tala', 'Filter records')}
      >
        {filterOptions.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className={active ? 'kw-pill kw-pill--active' : 'kw-pill'}
              aria-pressed={active}
              onClick={() => setFilter(opt.id)}
            >
              {t(lang, opt.fil, opt.en)}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="kw-banner kw-banner--error" role="alert">
          <Icon name="info" />
          <span className="kw-banner-text">{errorMsg}</span>
        </div>
      )}

      {voidedEntry && (
        <UndoBanner
          message={t(lang, 'Inalis ang tala.', 'Entry removed.')}
          undoLabel={t(lang, 'Ibalik', 'Undo')}
          onUndo={() => void handleRestore()}
          onDismiss={() => setVoidedEntry(null)}
        />
      )}

      {filteredEntries.length === 0 ? (
        <div className="kw-empty">
          <Icon name="book" />
          <p>{emptyMessage}</p>
          <Button variant="primary" size="sm" onClick={onGoToToday}>
            <span>{t(lang, 'Magbenta', 'Sell now')}</span>
          </Button>
        </div>
      ) : (
        <div className="kw-product-list" role="list">
          {filteredEntries.map((entry) => {
            const timeLabel = formatManilaTime(entry.createdAt);

            if (entry.kind === 'sale') {
              const product = productById.get(entry.productId);
              const isManual = entry.source === 'logged';
              const metaParts = [
                formatUnits(entry.qty, lang),
                formatPeso(entry.unitPriceCentavos),
              ];
              if (!isManual) {
                metaParts.push(t(lang, 'Mula sa bilang', 'From count'));
              }
              if (timeLabel) {
                metaParts.push(timeLabel);
              }

              return (
                <div
                  key={`sale-${entry.id}`}
                  className="kw-record-row"
                  role="listitem"
                >
                  <div className="kw-record-main">
                    <div className="kw-product-row-pic">
                      <PackArt
                        artId={entry.artId}
                        imageDataUrl={product?.imageDataUrl}
                        alt={product?.name ?? entry.productName}
                      />
                    </div>
                    <div className="kw-product-row-text">
                      <span className="kw-product-name">
                        {entry.productName}
                      </span>
                      <span className="kw-product-meta num">
                        {metaParts.join(' · ')}
                      </span>
                    </div>
                  </div>
                  <div className="kw-row">
                    <span className="kw-record-amount kw-text-leaf num">
                      {formatPeso(entry.totalCentavos, { signed: true })}
                    </span>
                    {!snapshot.isClosed && isManual && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyId === entry.id}
                        aria-label={`${t(lang, 'I-undo', 'Undo')}: ${entry.productName}`}
                        onClick={() => void handleVoid(entry)}
                      >
                        <Icon name="undo" />
                        <span>{t(lang, 'I-undo', 'Undo')}</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            }

            if (entry.kind === 'puhunan') {
              const title =
                entry.note || t(lang, 'Puhunan', 'Capital (Puhunan)');
              const metaParts = [t(lang, 'Puhunan', 'Capital')];
              if (timeLabel) metaParts.push(timeLabel);

              return (
                <div
                  key={`puhunan-${entry.id}`}
                  className="kw-record-row"
                  role="listitem"
                >
                  <div className="kw-record-main">
                    <div className="kw-record-icon">
                      <Icon name="money" />
                    </div>
                    <div className="kw-product-row-text">
                      <span className="kw-product-name">{title}</span>
                      <span className="kw-product-meta">
                        {metaParts.join(' · ')}
                      </span>
                    </div>
                  </div>
                  <div className="kw-row">
                    <span className="kw-record-amount kw-record-amount--neg num">
                      {formatPeso(-entry.amountCentavos)}
                    </span>
                    {!snapshot.isClosed && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyId === entry.id}
                        aria-label={`${t(lang, 'I-undo', 'Undo')}: ${title}`}
                        onClick={() => void handleVoid(entry)}
                      >
                        <Icon name="undo" />
                        <span>{t(lang, 'I-undo', 'Undo')}</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            }

            const cat = categoryById.get(entry.category);
            const catLabel = cat
              ? t(lang, cat.fil, cat.en)
              : t(lang, 'Gastos', 'Expense');
            const title = entry.note ? `${catLabel} — ${entry.note}` : catLabel;
            const metaParts = [t(lang, 'Gastos', 'Expense')];
            if (timeLabel) metaParts.push(timeLabel);

            return (
              <div
                key={`expense-${entry.id}`}
                className="kw-record-row"
                role="listitem"
              >
                <div className="kw-record-main">
                  <div className="kw-record-icon kw-record-icon--expense">
                    <Icon name={cat?.icon ?? 'dots'} />
                  </div>
                  <div className="kw-product-row-text">
                    <span className="kw-product-name">{title}</span>
                    <span className="kw-product-meta">
                      {metaParts.join(' · ')}
                    </span>
                  </div>
                </div>
                <div className="kw-row">
                  <span className="kw-record-amount kw-record-amount--neg num">
                    {formatPeso(-entry.amountCentavos)}
                  </span>
                  {!snapshot.isClosed && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === entry.id}
                      aria-label={`${t(lang, 'I-undo', 'Undo')}: ${title}`}
                      onClick={() => void handleVoid(entry)}
                    >
                      <Icon name="undo" />
                      <span>{t(lang, 'I-undo', 'Undo')}</span>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        title={t(lang, 'Buod ng araw', 'Day summary')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <ScallopedReceipt>
          <div className="kw-receipt-cap">
            <span className="kw-receipt-stamp">
              <Icon name="receipt" />
              <span>{bundle.preferences?.shopName ?? 'Kwenta'}</span>
            </span>
            <span className="kw-sub">
              {formatDateWithWeekday(snapshot.businessDate, lang)}
            </span>
          </div>

          <div className="kw-receipt-row">
            <span>{t(lang, 'Nabenta', 'Sold')}</span>
            <strong className="num">
              {formatUnits(snapshot.totalPacksSold, lang)}
            </strong>
          </div>

          {snapshot.inferredPacksSold > 0 && (
            <div className="kw-receipt-row kw-receipt-row--muted">
              <span>
                {t(lang, 'Naitala na', 'Logged')}:{' '}
                {formatUnits(snapshot.loggedPacksSold, lang)}
              </span>
              <span className="num">
                {t(lang, 'Dagdag sa bilang', 'From count')}:{' '}
                {formatUnits(snapshot.inferredPacksSold, lang)}
              </span>
            </div>
          )}

          <div className="kw-receipt-row">
            <span>{t(lang, 'Kabuuang benta', 'Total sales')}</span>
            <span className="num">{formatPeso(snapshot.totalSalesCentavos)}</span>
          </div>

          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Kabuuang puhunan', 'Total capital')}</span>
            <span className="num">
              {snapshot.totalPuhunanCentavos > 0
                ? formatPeso(-snapshot.totalPuhunanCentavos)
                : formatPeso(0)}
            </span>
          </div>

          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Iba pang gastos', 'Other expenses')}</span>
            <span className="num">
              {snapshot.totalExpensesCentavos > 0
                ? formatPeso(-snapshot.totalExpensesCentavos)
                : formatPeso(0)}
            </span>
          </div>

          {snapshot.totalSpoiledPacks > 0 && (
            <div className="kw-receipt-row kw-receipt-row--muted">
              <span>{t(lang, 'Nasirang paninda', 'Spoiled stock')}</span>
              <span className="num">
                {formatUnits(snapshot.totalSpoiledPacks, lang)}
              </span>
            </div>
          )}

          <div
            className={
              isLoss
                ? 'kw-receipt-row kw-receipt-row--total kw-receipt-row--loss'
                : 'kw-receipt-row kw-receipt-row--total kw-text-leaf'
            }
          >
            <span className="kw-row">
              <Icon name={isLoss ? 'info' : 'tick'} />
              <span>
                {isLoss
                  ? t(lang, 'Lugi', 'Loss')
                  : snapshot.isClosed
                    ? t(lang, 'Kita', 'Profit')
                    : t(lang, 'Tantiyang kita', 'Estimated profit')}
              </span>
            </span>
            <span className="num">{formatPeso(snapshot.profitCentavos)}</span>
          </div>
        </ScallopedReceipt>

        <Button
          variant="secondary"
          fullWidth
          onClick={() => {
            setSummaryOpen(false);
            onOpenReports();
          }}
        >
          <Icon name="chart" />
          <span>{t(lang, 'Mga ulat', 'Reports')}</span>
        </Button>
      </BottomSheet>
    </div>
  );
}
