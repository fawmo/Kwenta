import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  recordExpense,
  recordPuhunan,
  recordSale,
  restockProduct,
  updatePreferences,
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
  Stepper,
  UndoBanner,
} from '../../design/components';
import { Icon } from '../../design/icons';
import { formatDateWithWeekday } from '../../domain/calendar';
import { formatPeso, parsePesoInput } from '../../domain/money';
import type {
  DaySnapshot,
  ExpenseCategory,
  Language,
  ProductDaySummary,
  ProductViewMode,
} from '../../domain/types';
import { EXPENSE_CATEGORIES, formatUnits, t } from '../../i18n/copy';

export interface TodayScreenProps {
  bundle: ShopStateBundle;
  snapshot: DaySnapshot;
  lang: Language;
  realTodayKey: string;
  onRefresh: () => Promise<void>;
  onAnnounce: (msg: string) => void;
  onOpenClosing: () => void;
  onExitDemo: () => Promise<void>;
  onCarryOverToToday: () => Promise<void>;
}

interface UndoItem {
  kind: 'sale' | 'puhunan' | 'expense';
  id: string;
  message: string;
}

const QUICK_SALE_PILLS = [1, 3, 5, 10];

export function TodayScreen({
  bundle,
  snapshot,
  lang,
  realTodayKey,
  onRefresh,
  onAnnounce,
  onOpenClosing,
  onExitDemo,
  onCarryOverToToday,
}: TodayScreenProps) {
  const [undoItem, setUndoItem] = useState<UndoItem | null>(null);
  const [pageError, setPageError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const [summaryOpen, setSummaryOpen] = useState(false);

  // Multi-pack sale sheet
  const [saleProductId, setSaleProductId] = useState<string | null>(null);
  const [saleQty, setSaleQty] = useState(1);
  const [saleError, setSaleError] = useState('');

  // Restock sheet
  const [restockProductId, setRestockProductId] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState(10);
  const [restockPuhunanInput, setRestockPuhunanInput] = useState('');
  const [restockError, setRestockError] = useState('');

  // Puhunan sheet
  const [puhunanOpen, setPuhunanOpen] = useState(false);
  const [puhunanAmount, setPuhunanAmount] = useState('');
  const [puhunanNote, setPuhunanNote] = useState('');
  const [puhunanError, setPuhunanError] = useState('');

  // Expense sheet
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('transport');
  const [expenseNote, setExpenseNote] = useState('');
  const [expenseError, setExpenseError] = useState('');

  const saleStepperId = useId();
  const restockStepperId = useId();
  const restockPuhunanId = useId();
  const puhunanAmountId = useId();
  const puhunanNoteId = useId();
  const expenseAmountId = useId();
  const expenseNoteId = useId();

  const shopName = bundle.preferences?.shopName ?? '';
  const dateLabel = formatDateWithWeekday(snapshot.businessDate, lang);
  const isDemo = Boolean(bundle.preferences?.isDemo);
  const viewMode: ProductViewMode = bundle.preferences?.productView ?? 'grid';
  const showUnclosedPriorBanner = !snapshot.isClosed && snapshot.businessDate < realTodayKey;
  const isLoss = snapshot.profitCentavos < 0;

  const activeProducts = snapshot.products.filter((row) => row.product.active);

  const selectedSaleRow: ProductDaySummary | null = saleProductId
    ? activeProducts.find((r) => r.product.id === saleProductId) ?? null
    : null;

  const selectedRestockRow: ProductDaySummary | null = restockProductId
    ? activeProducts.find((r) => r.product.id === restockProductId) ?? null
    : null;

  const handleHeroKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSummaryOpen(true);
    }
  };

  const handleSwitchView = async (nextView: ProductViewMode) => {
    if (nextView === viewMode) return;
    setPageError('');
    try {
      await updatePreferences({ productView: nextView });
      await onRefresh();
    } catch {
      setPageError(
        t(lang, 'Hindi nabago ang ayos ng paninda.', 'Could not switch the product view.')
      );
    }
  };

  const handleQuickPlusOne = async (row: ProductDaySummary) => {
    if (busyAction) return;
    const onHand = Math.max(0, row.actualLeft);
    if (onHand < 1) {
      openRestockSheet(row.product.id);
      return;
    }

    setBusyAction(true);
    setPageError('');
    try {
      const created = await recordSale({
        businessDate: snapshot.businessDate,
        productId: row.product.id,
        qty: 1,
      });
      await onRefresh();
      const msg = t(
        lang,
        `Nabenta: 1 pack ng ${row.product.name} (${formatPeso(row.product.priceCentavos)})`,
        `Sold: 1 pack of ${row.product.name} (${formatPeso(row.product.priceCentavos)})`
      );
      setUndoItem({ kind: 'sale', id: created.id, message: msg });
      onAnnounce(msg);
    } catch {
      setPageError(
        t(
          lang,
          'Hindi naitala ang benta. Pakisubukan muli.',
          'Could not record the sale. Please try again.'
        )
      );
    } finally {
      setBusyAction(false);
    }
  };

  const openSaleSheet = (row: ProductDaySummary) => {
    setSaleProductId(row.product.id);
    setSaleQty(1);
    setSaleError('');
  };

  const openRestockSheet = (productId: string) => {
    setSaleProductId(null);
    setRestockProductId(productId);
    setRestockQty(10);
    setRestockPuhunanInput('');
    setRestockError('');
  };

  const handleSubmitSale = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedSaleRow || busyAction) return;

    const onHand = Math.max(0, selectedSaleRow.actualLeft);
    if (onHand <= 0) {
      setSaleError(t(lang, 'Ubos na ang stock ng panindang ito.', 'This product is out of stock.'));
      return;
    }
    if (!Number.isInteger(saleQty) || saleQty < 1 || saleQty > onHand) {
      setSaleError(
        t(
          lang,
          `Pumili ng 1 hanggang ${onHand} pack lang.`,
          `Choose between 1 and ${onHand} pack(s) only.`
        )
      );
      return;
    }

    setBusyAction(true);
    setSaleError('');
    try {
      const created = await recordSale({
        businessDate: snapshot.businessDate,
        productId: selectedSaleRow.product.id,
        qty: saleQty,
      });
      await onRefresh();
      const total = saleQty * selectedSaleRow.product.priceCentavos;
      const msg = t(
        lang,
        `Nabenta: ${formatUnits(saleQty, lang)} ng ${selectedSaleRow.product.name} (${formatPeso(total)})`,
        `Sold: ${formatUnits(saleQty, lang)} of ${selectedSaleRow.product.name} (${formatPeso(total)})`
      );
      setUndoItem({ kind: 'sale', id: created.id, message: msg });
      onAnnounce(msg);
      setSaleProductId(null);
    } catch {
      setSaleError(
        t(
          lang,
          'Hindi naitala ang benta. Pakisubukan muli.',
          'Could not record the sale. Please try again.'
        )
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitRestock = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedRestockRow || busyAction) return;

    if (!Number.isInteger(restockQty) || restockQty < 1 || restockQty > 999) {
      setRestockError(
        t(lang, 'Maglagay ng 1 hanggang 999 packs.', 'Enter between 1 and 999 packs.')
      );
      return;
    }

    const parsedPuhunan = parsePesoInput(restockPuhunanInput, { allowZero: true });
    if (!parsedPuhunan.ok) {
      setRestockError(
        t(
          lang,
          'Maglagay ng tamang halaga ng puhunan o iwanang blangko.',
          'Enter a valid puhunan amount or leave blank.'
        )
      );
      return;
    }

    setBusyAction(true);
    setRestockError('');
    try {
      await restockProduct({
        businessDate: snapshot.businessDate,
        productId: selectedRestockRow.product.id,
        qty: restockQty,
        ...(parsedPuhunan.centavos > 0
          ? {
              puhunanCentavos: parsedPuhunan.centavos,
              puhunanNote: t(
                lang,
                `Dagdag stock: ${selectedRestockRow.product.name}`,
                `Restock: ${selectedRestockRow.product.name}`
              ),
            }
          : {}),
      });
      await onRefresh();
      const msg = t(
        lang,
        `Nadagdagan ng ${formatUnits(restockQty, lang)} ang ${selectedRestockRow.product.name}`,
        `Added ${formatUnits(restockQty, lang)} to ${selectedRestockRow.product.name}`
      );
      onAnnounce(msg);
      setRestockProductId(null);
    } catch {
      setRestockError(
        t(
          lang,
          'Hindi naidagdag ang stock. Pakisubukan muli.',
          'Could not add stock. Please try again.'
        )
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitPuhunan = async (event: FormEvent) => {
    event.preventDefault();
    if (busyAction) return;

    const parsed = parsePesoInput(puhunanAmount, { allowZero: false });
    if (!parsed.ok) {
      setPuhunanError(
        t(lang, 'Maglagay ng halagang higit sa ₱0.', 'Enter an amount greater than ₱0.')
      );
      return;
    }

    setBusyAction(true);
    setPuhunanError('');
    try {
      const created = await recordPuhunan({
        businessDate: snapshot.businessDate,
        amountCentavos: parsed.centavos,
        note: puhunanNote.trim() || undefined,
      });
      await onRefresh();
      const msg = t(
        lang,
        `Naitala ang puhunan: ${formatPeso(parsed.centavos)}`,
        `Recorded puhunan: ${formatPeso(parsed.centavos)}`
      );
      setUndoItem({ kind: 'puhunan', id: created.id, message: msg });
      onAnnounce(msg);
      setPuhunanAmount('');
      setPuhunanNote('');
      setPuhunanOpen(false);
    } catch {
      setPuhunanError(
        t(
          lang,
          'Hindi naitala ang puhunan. Pakisubukan muli.',
          'Could not save puhunan. Please try again.'
        )
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitExpense = async (event: FormEvent) => {
    event.preventDefault();
    if (busyAction) return;

    const parsed = parsePesoInput(expenseAmount, { allowZero: false });
    if (!parsed.ok) {
      setExpenseError(
        t(lang, 'Maglagay ng halagang higit sa ₱0.', 'Enter an amount greater than ₱0.')
      );
      return;
    }

    setBusyAction(true);
    setExpenseError('');
    try {
      const created = await recordExpense({
        businessDate: snapshot.businessDate,
        category: expenseCategory,
        amountCentavos: parsed.centavos,
        note: expenseCategory === 'other' ? expenseNote.trim() || undefined : undefined,
      });
      await onRefresh();
      const catMeta = EXPENSE_CATEGORIES.find((c) => c.id === expenseCategory);
      const catLabel = catMeta ? t(lang, catMeta.fil, catMeta.en) : expenseCategory;
      const msg = t(
        lang,
        `Naitala ang gastos (${catLabel}): ${formatPeso(parsed.centavos)}`,
        `Recorded expense (${catLabel}): ${formatPeso(parsed.centavos)}`
      );
      setUndoItem({ kind: 'expense', id: created.id, message: msg });
      onAnnounce(msg);
      setExpenseAmount('');
      setExpenseNote('');
      setExpenseOpen(false);
    } catch {
      setExpenseError(
        t(
          lang,
          'Hindi naitala ang gastos. Pakisubukan muli.',
          'Could not save expense. Please try again.'
        )
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleUndo = async () => {
    if (!undoItem || busyAction) return;
    setBusyAction(true);
    setPageError('');
    try {
      if (undoItem.kind === 'sale') {
        await voidSale(undoItem.id);
      } else if (undoItem.kind === 'puhunan') {
        await voidPuhunan(undoItem.id);
      } else {
        await voidExpense(undoItem.id);
      }
      await onRefresh();
      const undoneMsg = t(lang, 'Naibalik ang huling tala.', 'Undid the last entry.');
      onAnnounce(undoneMsg);
      setUndoItem(null);
    } catch {
      setPageError(
        t(lang, 'Hindi naibalik ang huling tala.', 'Could not undo the last entry.')
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleExitDemoClick = async () => {
    if (busyAction) return;
    setBusyAction(true);
    setPageError('');
    try {
      await onExitDemo();
    } catch {
      setPageError(
        t(lang, 'Hindi maisara ang demo ngayon.', 'Could not exit demo right now.')
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleCarryOverClick = async () => {
    if (busyAction) return;
    setBusyAction(true);
    setPageError('');
    try {
      await onCarryOverToToday();
    } catch {
      setPageError(
        t(lang, 'Hindi mailipat ang stock sa ngayon.', 'Could not carry over stock to today.')
      );
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="kw-stack">
      {isDemo && (
        <div className="kw-banner kw-banner--demo" role="region" aria-label={t(lang, 'Demo mode', 'Demo mode')}>
          <div className="kw-stack kw-grow">
            <div className="kw-row">
              <Icon name="sparkle" />
              <strong>{t(lang, 'Demo lang ito', 'Demo sandbox')}</strong>
            </div>
            <span className="kw-banner-text">
              {t(
                lang,
                'Halimbawang tindahan lang ito para masubukan ang Kwenta.',
                'This is a sample shop so you can try Kwenta safely.'
              )}
            </span>
            <div>
              <Button
                variant="primary"
                size="sm"
                disabled={busyAction}
                onClick={handleExitDemoClick}
              >
                {t(lang, 'Simulan ang sariling tindahan', 'Start my own shop')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showUnclosedPriorBanner && (
        <div className="kw-banner kw-banner--warn" role="status">
          <div className="kw-stack kw-grow">
            <div className="kw-row">
              <Icon name="calendar" />
              <strong>
                {t(
                  lang,
                  `Hindi pa sarado ang ${formatDateWithWeekday(snapshot.businessDate, lang)}`,
                  `${formatDateWithWeekday(snapshot.businessDate, lang)} is still open`
                )}
              </strong>
            </div>
            <span className="kw-banner-text">
              {t(
                lang,
                'Bilangin muna ang natirang stock o ilipat agad ang stock sa araw na ito.',
                'Count remaining stock to close it, or carry your stock over to today.'
              )}
            </span>
            <div className="kw-row kw-row--wrap">
              <Button
                variant="primary"
                size="sm"
                disabled={busyAction}
                onClick={onOpenClosing}
              >
                {t(lang, 'Bilangin at isara', 'Count & close')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busyAction}
                onClick={handleCarryOverClick}
              >
                {t(lang, 'Ilipat sa ngayon', 'Carry over to today')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {pageError && (
        <div className="kw-banner kw-banner--error" role="alert">
          <Icon name="info" />
          <span className="kw-banner-text">{pageError}</span>
        </div>
      )}

      {/* Hero card */}
      <div
        className={isLoss ? 'kw-hero kw-hero--loss' : 'kw-hero'}
        role="button"
        tabIndex={0}
        aria-label={t(lang, 'Buksan ang buod ng araw', 'Open daily summary')}
        onClick={() => setSummaryOpen(true)}
        onKeyDown={handleHeroKeyDown}
      >
        <div className="kw-hero-lead">
          <div className="kw-hero-eyebrow">
            <span>{t(lang, 'Buod ngayong araw', 'Daily ledger')}</span>
            <span>{snapshot.isClosed ? t(lang, 'Sarado na', 'Closed') : dateLabel}</span>
          </div>
          <div className="kw-hero-hint">
            {isLoss && <Icon name="info" />}
            <span>
              {isLoss
                ? t(lang, 'Tinatayang lugi', 'Estimated loss')
                : t(lang, 'Tinatayang kita', 'Estimated profit')}
            </span>
          </div>
          <div className="kw-hero-amount num">{formatPeso(snapshot.profitCentavos)}</div>
          <div className="kw-hero-hint">
            <Icon name="receipt" />
            <span>{t(lang, 'Pindutin para sa buod ng araw', 'Tap for daily summary')}</span>
          </div>
        </div>

        <div className="kw-hero-stats">
          <div className="kw-hero-stat">
            <span className="kw-hero-stat-label">{t(lang, 'Benta ngayon', 'Sales today')}</span>
            <span className="kw-hero-stat-value num">
              {formatPeso(snapshot.totalSalesCentavos)}
            </span>
          </div>
          <div className="kw-hero-stat">
            <span className="kw-hero-stat-label">{t(lang, 'Nabenta', 'Sold')}</span>
            <span className="kw-hero-stat-value num">
              {formatUnits(snapshot.totalPacksSold, lang)}
            </span>
          </div>
        </div>
      </div>

      {undoItem && (
        <UndoBanner
          message={undoItem.message}
          undoLabel={t(lang, 'Ibalik', 'Undo')}
          onUndo={handleUndo}
          onDismiss={() => setUndoItem(null)}
        />
      )}

      {/* Product section header + grid/list toggle */}
      <div className="kw-section-top">
        <h2>{t(lang, 'Paninda', 'Products')}</h2>
        <div
          className="kw-segmented"
          role="group"
          aria-label={t(lang, 'Ayos ng paninda', 'Product layout')}
        >
          <button
            type="button"
            className={viewMode === 'grid' ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
            aria-pressed={viewMode === 'grid'}
            onClick={() => handleSwitchView('grid')}
          >
            <Icon name="grid" />
            <span>{t(lang, 'Mga larawan', 'Grid')}</span>
          </button>
          <button
            type="button"
            className={viewMode === 'list' ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
            aria-pressed={viewMode === 'list'}
            onClick={() => handleSwitchView('list')}
          >
            <Icon name="list" />
            <span>{t(lang, 'Listahan', 'List')}</span>
          </button>
        </div>
      </div>

      {/* Product cards */}
      {activeProducts.length === 0 ? (
        <div className="kw-empty">
          <Icon name="box" />
          <p className="kw-sub">
            {t(
              lang,
              'Wala pang aktibong paninda. Magdagdag sa tab na Paninda.',
              'No active products yet. Add one in the Products tab.'
            )}
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="kw-product-grid">
          {activeProducts.map((row) => {
            const onHand = Math.max(0, row.actualLeft);
            const badgeClass =
              onHand === 0
                ? 'kw-stock-badge kw-stock-badge--out'
                : onHand <= 5
                  ? 'kw-stock-badge kw-stock-badge--low'
                  : 'kw-stock-badge';

            return (
              <div key={row.product.id} className="kw-product-tile">
                <button
                  type="button"
                  className="kw-product-tile-info"
                  onClick={() => openSaleSheet(row)}
                  aria-label={t(
                    lang,
                    `${row.product.name}, ${formatPeso(row.product.priceCentavos)}, ${onHand === 0 ? 'ubos na' : `${onHand} pa`}. Pindutin para sa maramihang benta.`,
                    `${row.product.name}, ${formatPeso(row.product.priceCentavos)}, ${onHand === 0 ? 'out of stock' : `${onHand} left`}. Tap for bulk sale.`
                  )}
                >
                  <span className="kw-product-tile-pic">
                    <PackArt
                      artId={row.product.artId}
                      imageDataUrl={row.product.imageDataUrl}
                      alt={row.product.name}
                    />
                  </span>
                  <span className="kw-product-name">{row.product.name}</span>
                  <span className="kw-product-meta num">
                    {formatPeso(row.product.priceCentavos)}
                  </span>
                  <span className={`${badgeClass} num`}>
                    {onHand === 0
                      ? t(lang, 'Ubos na', 'Out of stock')
                      : t(lang, `${onHand} pa`, `${onHand} left`)}
                  </span>
                </button>

                {onHand > 0 ? (
                  <button
                    type="button"
                    className="kw-plus-one num"
                    disabled={busyAction}
                    aria-label={t(
                      lang,
                      `Magbenta ng 1 ${row.product.name}`,
                      `Sell 1 ${row.product.name}`
                    )}
                    onClick={() => handleQuickPlusOne(row)}
                  >
                    +1
                  </button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    disabled={busyAction}
                    onClick={() => openRestockSheet(row.product.id)}
                  >
                    {t(lang, 'Dagdag', 'Restock')}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="kw-product-list">
          {activeProducts.map((row) => {
            const onHand = Math.max(0, row.actualLeft);
            const badgeClass =
              onHand === 0
                ? 'kw-stock-badge kw-stock-badge--out'
                : onHand <= 5
                  ? 'kw-stock-badge kw-stock-badge--low'
                  : 'kw-stock-badge';

            return (
              <div key={row.product.id} className="kw-product-row">
                <button
                  type="button"
                  className="kw-product-row-info"
                  onClick={() => openSaleSheet(row)}
                >
                  <span className="kw-product-row-pic">
                    <PackArt
                      artId={row.product.artId}
                      imageDataUrl={row.product.imageDataUrl}
                      alt={row.product.name}
                    />
                  </span>
                  <span className="kw-product-row-text">
                    <span className="kw-product-name">{row.product.name}</span>
                    <span className="kw-row kw-row--wrap">
                      <span className="kw-product-meta num">
                        {formatPeso(row.product.priceCentavos)}
                      </span>
                      <span className={`${badgeClass} num`}>
                        {onHand === 0
                          ? t(lang, 'Ubos na', 'Out of stock')
                          : t(lang, `${onHand} pa`, `${onHand} left`)}
                      </span>
                    </span>
                  </span>
                </button>

                <div className="kw-product-row-action">
                  {onHand > 0 ? (
                    <button
                      type="button"
                      className="kw-plus-one num"
                      disabled={busyAction}
                      aria-label={t(
                        lang,
                        `Magbenta ng 1 ${row.product.name}`,
                        `Sell 1 ${row.product.name}`
                      )}
                      onClick={() => handleQuickPlusOne(row)}
                    >
                      +1
                    </button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyAction}
                      onClick={() => openRestockSheet(row.product.id)}
                    >
                      {t(lang, 'Dagdag', 'Restock')}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action row: + Puhunan, + Gastos, Bilangin ang natira */}
      <div className="kw-cat-grid">
        <Button
          variant="secondary"
          fullWidth
          onClick={() => {
            setPuhunanError('');
            setPuhunanOpen(true);
          }}
        >
          <Icon name="money" />
          <span>{t(lang, '+ Puhunan', '+ Puhunan')}</span>
        </Button>
        <Button
          variant="secondary"
          fullWidth
          onClick={() => {
            setExpenseError('');
            setExpenseOpen(true);
          }}
        >
          <Icon name="receipt" />
          <span>{t(lang, '+ Gastos', '+ Expense')}</span>
        </Button>
      </div>

      <Button variant="primary" size="lg" fullWidth onClick={onOpenClosing}>
        <Icon name="calc" />
        <span>{t(lang, 'Bilangin ang natira', 'Count remaining stock')}</span>
      </Button>

      {/* Buod ng araw BottomSheet */}
      <BottomSheet
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        title={t(lang, 'Buod ng araw', 'Daily summary')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <ScallopedReceipt>
          <div className="kw-receipt-cap">
            <span className="kw-receipt-stamp">
              <Icon name="store" />
              <span>{shopName}</span>
            </span>
            <span className="kw-sub">{formatDateWithWeekday(snapshot.businessDate, lang)}</span>
          </div>

          <div className="kw-receipt-row">
            <span>{t(lang, 'Kabuuang benta', 'Total sales')}</span>
            <strong className="num">{formatPeso(snapshot.totalSalesCentavos)}</strong>
          </div>
          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Kabuuang puhunan', 'Total puhunan')}</span>
            <span className="num">{formatPeso(snapshot.totalPuhunanCentavos)}</span>
          </div>
          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Iba pang gastos', 'Other expenses')}</span>
            <span className="num">{formatPeso(snapshot.totalExpensesCentavos)}</span>
          </div>
          {snapshot.totalSpoiledPacks > 0 && (
            <div className="kw-receipt-row kw-receipt-row--muted">
              <span>{t(lang, 'Nasira', 'Spoiled')}</span>
              <span className="num">{formatUnits(snapshot.totalSpoiledPacks, lang)}</span>
            </div>
          )}

          <div
            className={
              isLoss
                ? 'kw-receipt-row kw-receipt-row--total kw-receipt-row--loss'
                : 'kw-receipt-row kw-receipt-row--total'
            }
          >
            <span>
              {isLoss
                ? t(lang, 'Tinatayang lugi', 'Estimated loss')
                : t(lang, 'Tinatayang kita', 'Estimated profit')}
            </span>
            <span className="num">{formatPeso(snapshot.profitCentavos)}</span>
          </div>
        </ScallopedReceipt>

        <details className="kw-faq-item">
          <summary className="kw-faq-summary">
            <span>
              {t(
                lang,
                `Benta bawat paninda (${formatUnits(snapshot.totalPacksSold, lang)})`,
                `Sales by product (${formatUnits(snapshot.totalPacksSold, lang)})`
              )}
            </span>
            <Icon name="next" />
          </summary>
          <div className="kw-stack">
            {snapshot.products.filter((p) => p.totalPacksSold > 0).length === 0 ? (
              <p className="kw-sub">
                {t(lang, 'Wala pang naitalang benta ngayon.', 'No sales recorded yet today.')}
              </p>
            ) : (
              snapshot.products
                .filter((p) => p.totalPacksSold > 0)
                .map((p) => (
                  <div key={p.product.id} className="kw-receipt-row">
                    <span>
                      {p.product.name} ({formatUnits(p.totalPacksSold, lang)})
                    </span>
                    <strong className="num">{formatPeso(p.totalSalesCentavos)}</strong>
                  </div>
                ))
            )}
          </div>
        </details>
      </BottomSheet>

      {/* Bagong benta BottomSheet */}
      <BottomSheet
        open={Boolean(selectedSaleRow)}
        onClose={() => setSaleProductId(null)}
        title={t(lang, 'Bagong benta', 'New sale')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        {selectedSaleRow && (
          <form className="kw-stack" onSubmit={handleSubmitSale} noValidate>
            <div className="kw-row">
              <span className="kw-product-row-pic">
                <PackArt
                  artId={selectedSaleRow.product.artId}
                  imageDataUrl={selectedSaleRow.product.imageDataUrl}
                  alt={selectedSaleRow.product.name}
                />
              </span>
              <div className="kw-product-row-text kw-grow">
                <span className="kw-product-name">{selectedSaleRow.product.name}</span>
                <span className="kw-product-meta num">
                  {t(
                    lang,
                    `${formatPeso(selectedSaleRow.product.priceCentavos)} / pack · ${formatUnits(Math.max(0, selectedSaleRow.actualLeft), lang)} ang natitira`,
                    `${formatPeso(selectedSaleRow.product.priceCentavos)} / pack · ${formatUnits(Math.max(0, selectedSaleRow.actualLeft), lang)} left`
                  )}
                </span>
              </div>
            </div>

            {selectedSaleRow.actualLeft <= 0 ? (
              <div className="kw-stack">
                <div className="kw-banner kw-banner--warn" role="status">
                  <Icon name="info" />
                  <span className="kw-banner-text">
                    {t(
                      lang,
                      'Ubos na ang stock nito. Magdagdag muna ng stock bago magbenta.',
                      'This item is out of stock. Add stock first before recording a sale.'
                    )}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={() => openRestockSheet(selectedSaleRow.product.id)}
                >
                  <Icon name="plus" />
                  <span>{t(lang, 'Dagdagan ang stock', 'Add stock')}</span>
                </Button>
              </div>
            ) : (
              <>
                <div className="kw-field">
                  <label htmlFor={saleStepperId} className="kw-label">
                    {t(lang, 'Ilang pack ang binili?', 'How many packs sold?')}
                  </label>
                  <Stepper
                    id={saleStepperId}
                    value={saleQty}
                    min={1}
                    max={Math.max(1, selectedSaleRow.actualLeft)}
                    large
                    label={t(lang, 'Bilang ng pack', 'Number of packs')}
                    onChange={(next) => {
                      setSaleQty(next);
                      if (saleError) setSaleError('');
                    }}
                  />
                </div>

                <div
                  className="kw-pills"
                  role="group"
                  aria-label={t(lang, 'Mabilis na bilang', 'Quick quantities')}
                >
                  {QUICK_SALE_PILLS.map((qty) => {
                    const disabled = qty > selectedSaleRow.actualLeft;
                    const active = saleQty === qty;
                    return (
                      <button
                        key={qty}
                        type="button"
                        disabled={disabled}
                        className={active ? 'kw-pill kw-pill--active num' : 'kw-pill num'}
                        onClick={() => {
                          setSaleQty(qty);
                          if (saleError) setSaleError('');
                        }}
                      >
                        {qty}
                      </button>
                    );
                  })}
                </div>

                <div className="kw-card">
                  <div className="kw-row kw-row--between">
                    <span className="kw-sub">{t(lang, 'Kabuuang benta', 'Total sale')}</span>
                    <strong className="num">
                      {formatPeso(saleQty * selectedSaleRow.product.priceCentavos)}
                    </strong>
                  </div>
                </div>

                {saleError && (
                  <span className="kw-field-error" role="alert">
                    {saleError}
                  </span>
                )}

                <Button type="submit" variant="primary" size="lg" fullWidth disabled={busyAction}>
                  {t(lang, 'Itala ang benta', 'Record sale')}
                </Button>
              </>
            )}
          </form>
        )}
      </BottomSheet>

      {/* Dagdag na stock BottomSheet */}
      <BottomSheet
        open={Boolean(selectedRestockRow)}
        onClose={() => setRestockProductId(null)}
        title={t(lang, 'Dagdag na stock', 'Add stock')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        {selectedRestockRow && (
          <form className="kw-stack" onSubmit={handleSubmitRestock} noValidate>
            <div className="kw-row">
              <span className="kw-product-row-pic">
                <PackArt
                  artId={selectedRestockRow.product.artId}
                  imageDataUrl={selectedRestockRow.product.imageDataUrl}
                  alt={selectedRestockRow.product.name}
                />
              </span>
              <div className="kw-product-row-text kw-grow">
                <span className="kw-product-name">{selectedRestockRow.product.name}</span>
                <span className="kw-product-meta num">
                  {t(
                    lang,
                    `Kasalukuyang natitira: ${formatUnits(Math.max(0, selectedRestockRow.actualLeft), lang)}`,
                    `Currently left: ${formatUnits(Math.max(0, selectedRestockRow.actualLeft), lang)}`
                  )}
                </span>
              </div>
            </div>

            <div className="kw-field">
              <label htmlFor={restockStepperId} className="kw-label">
                {t(lang, 'Ilang pack ang idadagdag?', 'How many packs to add?')}
              </label>
              <Stepper
                id={restockStepperId}
                value={restockQty}
                min={1}
                max={999}
                large
                label={t(lang, 'Dagdag na pack', 'Packs to add')}
                onChange={(next) => {
                  setRestockQty(next);
                  if (restockError) setRestockError('');
                }}
              />
            </div>

            <div className="kw-field">
              <label htmlFor={restockPuhunanId} className="kw-label">
                {t(lang, 'Dagdag na puhunan (₱)', 'Additional puhunan (₱)')}
              </label>
              <input
                id={restockPuhunanId}
                type="text"
                inputMode="decimal"
                className="kw-input num"
                value={restockPuhunanInput}
                placeholder={t(lang, 'Opsyonal (hal. 300)', 'Optional (e.g. 300)')}
                onChange={(e) => {
                  setRestockPuhunanInput(e.target.value);
                  if (restockError) setRestockError('');
                }}
              />
            </div>

            {restockError && (
              <span className="kw-field-error" role="alert">
                {restockError}
              </span>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth disabled={busyAction}>
              {t(lang, 'Idagdag sa stock', 'Add to stock')}
            </Button>
          </form>
        )}
      </BottomSheet>

      {/* Bagong puhunan BottomSheet */}
      <BottomSheet
        open={puhunanOpen}
        onClose={() => setPuhunanOpen(false)}
        title={t(lang, 'Bagong puhunan', 'Add puhunan')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <form className="kw-stack" onSubmit={handleSubmitPuhunan} noValidate>
          <p className="kw-sub">
            {t(
              lang,
              'Itala ang kabuuang puhunan na inilabas mo para sa paninda ngayon (hindi kailangang bawat pack).',
              'Record the overall capital spent on stock today (no per-pack cost needed).'
            )}
          </p>

          <div className="kw-field">
            <label htmlFor={puhunanAmountId} className="kw-label">
              {t(lang, 'Halaga (₱)', 'Amount (₱)')}
            </label>
            <input
              id={puhunanAmountId}
              type="text"
              inputMode="decimal"
              className={puhunanError ? 'kw-input kw-input--error num' : 'kw-input num'}
              value={puhunanAmount}
              placeholder="500"
              aria-invalid={Boolean(puhunanError)}
              onChange={(e) => {
                setPuhunanAmount(e.target.value);
                if (puhunanError) setPuhunanError('');
              }}
            />
            {puhunanError && (
              <span className="kw-field-error" role="alert">
                {puhunanError}
              </span>
            )}
          </div>

          <div className="kw-field">
            <label htmlFor={puhunanNoteId} className="kw-label">
              {t(lang, 'Tala (opsyonal)', 'Note (optional)')}
            </label>
            <input
              id={puhunanNoteId}
              type="text"
              className="kw-input"
              maxLength={80}
              value={puhunanNote}
              placeholder={t(lang, 'Hal. Pinamiling saging at mantika', 'e.g. Ingredients & supplies')}
              onChange={(e) => setPuhunanNote(e.target.value)}
            />
          </div>

          <Button type="submit" variant="primary" size="lg" fullWidth disabled={busyAction}>
            {t(lang, 'Itala ang puhunan', 'Save puhunan')}
          </Button>
        </form>
      </BottomSheet>

      {/* Bagong gastos BottomSheet */}
      <BottomSheet
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        title={t(lang, 'Bagong gastos', 'Add expense')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <form className="kw-stack" onSubmit={handleSubmitExpense} noValidate>
          <div className="kw-field">
            <label htmlFor={expenseAmountId} className="kw-label">
              {t(lang, 'Halaga (₱)', 'Amount (₱)')}
            </label>
            <input
              id={expenseAmountId}
              type="text"
              inputMode="decimal"
              className={expenseError ? 'kw-input kw-input--error num' : 'kw-input num'}
              value={expenseAmount}
              placeholder="60"
              aria-invalid={Boolean(expenseError)}
              onChange={(e) => {
                setExpenseAmount(e.target.value);
                if (expenseError) setExpenseError('');
              }}
            />
            {expenseError && (
              <span className="kw-field-error" role="alert">
                {expenseError}
              </span>
            )}
          </div>

          <div className="kw-field">
            <span className="kw-label">{t(lang, 'Uri ng gastos', 'Expense category')}</span>
            <div
              className="kw-cat-grid"
              role="radiogroup"
              aria-label={t(lang, 'Uri ng gastos', 'Expense category')}
            >
              {EXPENSE_CATEGORIES.map((cat) => {
                const active = expenseCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={active ? 'kw-pill kw-pill--active' : 'kw-pill'}
                    onClick={() => setExpenseCategory(cat.id)}
                  >
                    <Icon name={cat.icon} />
                    <span>{t(lang, cat.fil, cat.en)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {expenseCategory === 'other' && (
            <div className="kw-field">
              <label htmlFor={expenseNoteId} className="kw-label">
                {t(lang, 'Tala (opsyonal)', 'Note (optional)')}
              </label>
              <input
                id={expenseNoteId}
                type="text"
                className="kw-input"
                maxLength={80}
                value={expenseNote}
                placeholder={t(lang, 'Hal. Yelo o load', 'e.g. Ice or mobile load')}
                onChange={(e) => setExpenseNote(e.target.value)}
              />
            </div>
          )}

          <p className="kw-sub">
            {t(
              lang,
              'Para sa pamasahe, balot, at iba pang gastos. Ilagay ang puhunan ng paninda sa + Puhunan.',
              'For transport, packaging, and other costs. Log stock capital under + Puhunan.'
            )}
          </p>

          <Button type="submit" variant="primary" size="lg" fullWidth disabled={busyAction}>
            {t(lang, 'Itala ang gastos', 'Save expense')}
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
