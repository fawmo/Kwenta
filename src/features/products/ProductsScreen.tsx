import { useId, useState, type FormEvent } from 'react';
import {
  addProduct,
  archiveProduct,
  restockProduct,
  updateProduct,
  type ShopStateBundle,
} from '../../db/repository';
import { PackArt } from '../../design/artwork';
import { BottomSheet, Button, ProgressBar, Stepper } from '../../design/components';
import { Icon } from '../../design/icons';
import { centavosToPesosInput, formatPeso, parsePesoInput } from '../../domain/money';
import type { DaySnapshot, Language, PackArtId, ProductDaySummary } from '../../domain/types';
import { formatUnits, PACK_LABELS, t } from '../../i18n/copy';

export interface ProductsScreenProps {
  bundle: ShopStateBundle;
  snapshot: DaySnapshot;
  lang: Language;
  onRefresh: () => Promise<void>;
  onAnnounce: (msg: string) => void;
  onOpenClosing: () => void;
}

const PACK_IDS: PackArtId[] = ['banana', 'crisps', 'sweets', 'pack'];

function parseWholePacks(raw: string): { ok: true; value: number } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) {
    return { ok: false };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 99_999) {
    return { ok: false };
  }
  return { ok: true, value: parsed };
}

export function ProductsScreen({
  snapshot,
  lang,
  onRefresh,
  onAnnounce,
  onOpenClosing,
}: ProductsScreenProps) {
  const [busy, setBusy] = useState(false);

  // Add/Edit sheet
  const [editorMode, setEditorMode] = useState<'closed' | 'add' | 'edit'>('closed');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [artId, setArtId] = useState<PackArtId>('banana');
  const [nameInput, setNameInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [openingInput, setOpeningInput] = useState('');
  const [formErrors, setFormErrors] = useState<{
    name?: string;
    price?: string;
    opening?: string;
    general?: string;
  }>({});

  // Archive confirmation sheet (in-app modal, never window.confirm)
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);

  // Restock sheet
  const [restockProductId, setRestockProductId] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState(10);
  const [restockPuhunanInput, setRestockPuhunanInput] = useState('');
  const [restockError, setRestockError] = useState('');

  const nameId = useId();
  const priceId = useId();
  const openingId = useId();
  const restockStepperId = useId();
  const restockPuhunanId = useId();

  const activeProducts = snapshot.products.filter((row) => row.product.active);
  const totalRemaining = activeProducts.reduce((acc, r) => acc + Math.max(0, r.actualLeft), 0);

  const editingRow: ProductDaySummary | null = editingProductId
    ? activeProducts.find((r) => r.product.id === editingProductId) ?? null
    : null;

  const restockRow: ProductDaySummary | null = restockProductId
    ? activeProducts.find((r) => r.product.id === restockProductId) ?? null
    : null;

  const parsedPrice = parsePesoInput(priceInput, { allowZero: false });
  const parsedOpening = parseWholePacks(openingInput);
  const addPotentialSales =
    editorMode === 'add' && parsedPrice.ok && parsedOpening.ok
      ? parsedPrice.centavos * parsedOpening.value
      : null;

  const openAddSheet = () => {
    setEditorMode('add');
    setEditingProductId(null);
    setArtId('banana');
    setNameInput('');
    setPriceInput('');
    setOpeningInput('');
    setFormErrors({});
    setArchiveConfirmOpen(false);
  };

  const openEditSheet = (row: ProductDaySummary) => {
    setEditorMode('edit');
    setEditingProductId(row.product.id);
    setArtId(row.product.artId);
    setNameInput(row.product.name);
    setPriceInput(centavosToPesosInput(row.product.priceCentavos));
    setOpeningInput('');
    setFormErrors({});
    setArchiveConfirmOpen(false);
  };

  const openRestockSheet = (productId: string) => {
    setRestockProductId(productId);
    setRestockQty(10);
    setRestockPuhunanInput('');
    setRestockError('');
  };

  const handleSaveProduct = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;

    const nextErrors: { name?: string; price?: string; opening?: string } = {};
    if (!nameInput.trim()) {
      nextErrors.name = t(lang, 'Ilagay ang pangalan ng produkto.', 'Enter the product name.');
    }
    if (!parsedPrice.ok) {
      nextErrors.price = t(
        lang,
        'Maglagay ng tamang presyo (higit sa ₱0).',
        'Enter a valid price above ₱0.'
      );
    }
    if (editorMode === 'add' && !parsedOpening.ok) {
      nextErrors.opening = t(
        lang,
        'Maglagay ng buong bilang ng pack (0 pataas).',
        'Enter a whole number of packs (0 or more).'
      );
    }

    if (nextErrors.name || nextErrors.price || nextErrors.opening) {
      setFormErrors(nextErrors);
      return;
    }

    if (!parsedPrice.ok) return;

    setBusy(true);
    setFormErrors({});
    try {
      if (editorMode === 'add' && parsedOpening.ok) {
        await addProduct({
          name: nameInput.trim(),
          artId,
          priceCentavos: parsedPrice.centavos,
          openingPacks: parsedOpening.value,
          businessDate: snapshot.businessDate,
        });
        await onRefresh();
        onAnnounce(
          t(lang, `Naidagdag ang ${nameInput.trim()}.`, `Added ${nameInput.trim()}.`)
        );
        setEditorMode('closed');
      } else if (editorMode === 'edit' && editingProductId) {
        await updateProduct({
          id: editingProductId,
          name: nameInput.trim(),
          artId,
          priceCentavos: parsedPrice.centavos,
        });
        await onRefresh();
        onAnnounce(
          t(lang, `Nai-save ang ${nameInput.trim()}.`, `Saved ${nameInput.trim()}.`)
        );
        setEditorMode('closed');
      }
    } catch {
      setFormErrors({
        general: t(
          lang,
          'Hindi nai-save ang paninda. Pakisubukan muli.',
          'Could not save the product. Please try again.'
        ),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!editingProductId || busy) return;
    setBusy(true);
    try {
      const archivedName = editingRow?.product.name ?? nameInput.trim();
      await archiveProduct(editingProductId);
      await onRefresh();
      onAnnounce(
        t(lang, `Naitago ang ${archivedName}.`, `Archived ${archivedName}.`)
      );
      setArchiveConfirmOpen(false);
      setEditorMode('closed');
    } catch {
      setArchiveConfirmOpen(false);
      setFormErrors({
        general: t(
          lang,
          'Hindi naitago ang paninda. Pakisubukan muli.',
          'Could not archive the product. Please try again.'
        ),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRestock = async (event: FormEvent) => {
    event.preventDefault();
    if (!restockRow || busy) return;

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

    setBusy(true);
    setRestockError('');
    try {
      await restockProduct({
        businessDate: snapshot.businessDate,
        productId: restockRow.product.id,
        qty: restockQty,
        ...(parsedPuhunan.centavos > 0
          ? {
              puhunanCentavos: parsedPuhunan.centavos,
              puhunanNote: t(
                lang,
                `Dagdag stock: ${restockRow.product.name}`,
                `Restock: ${restockRow.product.name}`
              ),
            }
          : {}),
      });
      await onRefresh();
      onAnnounce(
        t(
          lang,
          `Nadagdagan ng ${formatUnits(restockQty, lang)} ang ${restockRow.product.name}`,
          `Added ${formatUnits(restockQty, lang)} to ${restockRow.product.name}`
        )
      );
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
      setBusy(false);
    }
  };

  return (
    <div className="kw-stack">
      <div className="kw-section-top">
        <div>
          <h1>{t(lang, 'Paninda', 'Products')}</h1>
          <p className="kw-sub num">
            {t(
              lang,
              `${formatUnits(totalRemaining, lang)} ang natitira`,
              `${formatUnits(totalRemaining, lang)} remaining`
            )}
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={openAddSheet}>
          <Icon name="plus" />
          <span>{t(lang, 'Bago', 'New')}</span>
        </Button>
      </div>

      {activeProducts.length === 0 ? (
        <div className="kw-empty">
          <Icon name="box" />
          <p className="kw-sub">
            {t(
              lang,
              'Wala pang aktibong paninda. Magdagdag ng bago para makapagbenta.',
              'No active products yet. Add a product to start selling.'
            )}
          </p>
          <Button variant="primary" onClick={openAddSheet}>
            <Icon name="plus" />
            <span>{t(lang, 'Magdagdag ng paninda', 'Add product')}</span>
          </Button>
        </div>
      ) : (
        <div className="kw-stack">
          {activeProducts.map((row) => {
            const remaining = Math.max(0, row.actualLeft);
            const available = Math.max(0, row.availablePacks);
            const badgeClass =
              remaining === 0
                ? 'kw-stock-badge kw-stock-badge--out'
                : remaining <= 5
                  ? 'kw-stock-badge kw-stock-badge--low'
                  : 'kw-stock-badge';

            return (
              <div key={row.product.id} className="kw-card">
                <div className="kw-row">
                  <span className="kw-product-row-pic">
                    <PackArt artId={row.product.artId} />
                  </span>
                  <div className="kw-product-row-text kw-grow">
                    <span className="kw-product-name">{row.product.name}</span>
                    <span className="kw-product-meta num">
                      {t(
                        lang,
                        `Presyo / pack: ${formatPeso(row.product.priceCentavos)}`,
                        `Price / pack: ${formatPeso(row.product.priceCentavos)}`
                      )}
                    </span>
                  </div>
                  <span className={`${badgeClass} num`}>
                    {remaining === 0
                      ? t(lang, 'Ubos na', 'Out')
                      : t(lang, `${remaining} pa`, `${remaining} left`)}
                  </span>
                </div>

                <div className="kw-stack">
                  <div className="kw-row kw-row--between">
                    <span className="kw-sub num">
                      {t(
                        lang,
                        `Natitira ${remaining} / ${available} packs`,
                        `Remaining ${remaining} / ${available} packs`
                      )}
                    </span>
                    <span className="kw-sub num">
                      {t(
                        lang,
                        `Nabenta: ${formatUnits(row.totalPacksSold, lang)}`,
                        `Sold: ${formatUnits(row.totalPacksSold, lang)}`
                      )}
                    </span>
                  </div>
                  <ProgressBar
                    value={remaining}
                    max={Math.max(1, available)}
                    label={t(
                      lang,
                      `Natitirang stock ng ${row.product.name}`,
                      `Remaining stock of ${row.product.name}`
                    )}
                  />
                </div>

                <div className="kw-row kw-row--between">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openRestockSheet(row.product.id)}
                  >
                    <Icon name="plus" />
                    <span>{t(lang, 'Stock', 'Stock')}</span>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => openEditSheet(row)}>
                    <Icon name="edit" />
                    <span>{t(lang, 'Baguhin', 'Edit')}</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Button variant="primary" size="lg" fullWidth onClick={onOpenClosing}>
        <Icon name="calc" />
        <span>{t(lang, 'Bilangin ang natira', 'Count remaining stock')}</span>
      </Button>

      {/* Add / Edit Product BottomSheet */}
      <BottomSheet
        open={editorMode !== 'closed'}
        onClose={() => setEditorMode('closed')}
        title={
          editorMode === 'add'
            ? t(lang, 'Bagong paninda', 'New product')
            : t(lang, 'Baguhin ang paninda', 'Edit product')
        }
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <form className="kw-stack" onSubmit={handleSaveProduct} noValidate>
          <div className="kw-field">
            <span className="kw-label">{t(lang, 'Larawan ng pakete', 'Pack illustration')}</span>
            <div
              className="kw-art-grid"
              role="radiogroup"
              aria-label={t(lang, 'Larawan ng pakete', 'Pack illustration')}
            >
              {PACK_IDS.map((id) => {
                const active = artId === id;
                const label = t(lang, PACK_LABELS[id].fil, PACK_LABELS[id].en);
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={active ? 'kw-art-option kw-art-option--active' : 'kw-art-option'}
                    onClick={() => setArtId(id)}
                  >
                    <span className="kw-art-option-pic">
                      <PackArt artId={id} />
                    </span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="kw-field">
            <label htmlFor={nameId} className="kw-label">
              {t(lang, 'Pangalan ng produkto', 'Product name')}
            </label>
            <input
              id={nameId}
              type="text"
              className={formErrors.name ? 'kw-input kw-input--error' : 'kw-input'}
              maxLength={50}
              value={nameInput}
              placeholder={t(lang, 'Hal. Banana chips', 'e.g. Banana chips')}
              aria-invalid={Boolean(formErrors.name)}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (formErrors.name) setFormErrors((p) => ({ ...p, name: undefined }));
              }}
            />
            {formErrors.name && (
              <span className="kw-field-error" role="alert">
                {formErrors.name}
              </span>
            )}
          </div>

          <div className="kw-field">
            <label htmlFor={priceId} className="kw-label">
              {t(lang, 'Presyo / pack (₱)', 'Price / pack (₱)')}
            </label>
            <input
              id={priceId}
              type="text"
              inputMode="decimal"
              className={formErrors.price ? 'kw-input kw-input--error num' : 'kw-input num'}
              value={priceInput}
              placeholder="25"
              aria-invalid={Boolean(formErrors.price)}
              onChange={(e) => {
                setPriceInput(e.target.value);
                if (formErrors.price) setFormErrors((p) => ({ ...p, price: undefined }));
              }}
            />
            {editorMode === 'edit' && (
              <span className="kw-sub">
                {t(
                  lang,
                  'Ang mga nakaraang benta ay mananatili sa lumang presyo.',
                  'Past sales will keep their original price.'
                )}
              </span>
            )}
            {formErrors.price && (
              <span className="kw-field-error" role="alert">
                {formErrors.price}
              </span>
            )}
          </div>

          {editorMode === 'add' && (
            <div className="kw-field">
              <label htmlFor={openingId} className="kw-label">
                {t(lang, 'Ilang pack sa simula?', 'Opening packs?')}
              </label>
              <input
                id={openingId}
                type="text"
                inputMode="numeric"
                className={formErrors.opening ? 'kw-input kw-input--error num' : 'kw-input num'}
                value={openingInput}
                placeholder="30"
                aria-invalid={Boolean(formErrors.opening)}
                onChange={(e) => {
                  setOpeningInput(e.target.value);
                  if (formErrors.opening) setFormErrors((p) => ({ ...p, opening: undefined }));
                }}
              />
              {formErrors.opening && (
                <span className="kw-field-error" role="alert">
                  {formErrors.opening}
                </span>
              )}
            </div>
          )}

          {addPotentialSales !== null && parsedOpening.ok && (
            <div className="kw-banner kw-banner--info" role="status" aria-live="polite">
              <Icon name="tick" />
              <span className="kw-banner-text num">
                {t(
                  lang,
                  `${formatPeso(addPotentialSales)} ang posibleng benta sa ${formatUnits(parsedOpening.value, lang)}`,
                  `${formatPeso(addPotentialSales)} potential sales from ${formatUnits(parsedOpening.value, lang)}`
                )}
              </span>
            </div>
          )}

          {formErrors.general && (
            <div className="kw-banner kw-banner--error" role="alert">
              <Icon name="info" />
              <span className="kw-banner-text">{formErrors.general}</span>
            </div>
          )}

          <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy}>
            {editorMode === 'add'
              ? t(lang, 'Idagdag ang paninda', 'Add product')
              : t(lang, 'I-save ang pagbabago', 'Save changes')}
          </Button>

          {editorMode === 'edit' && (
            <Button
              type="button"
              variant="ghost"
              fullWidth
              disabled={busy}
              onClick={() => setArchiveConfirmOpen(true)}
            >
              <Icon name="trash" />
              <span className="kw-text-bad">{t(lang, 'Itago ang paninda', 'Archive product')}</span>
            </Button>
          )}
        </form>
      </BottomSheet>

      {/* In-app Archive Confirmation BottomSheet */}
      <BottomSheet
        open={archiveConfirmOpen}
        onClose={() => setArchiveConfirmOpen(false)}
        title={t(lang, 'Itago ang paninda?', 'Archive product?')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <div className="kw-stack">
          <p className="kw-sub">
            {t(
              lang,
              `Mawawala ang "${editingRow?.product.name ?? ''}" sa listahan ng binebenta, pero mananatili ang mga lumang tala nito sa Talaan at ulat.`,
              `"${editingRow?.product.name ?? ''}" will be hidden from your selling list, while past sales stay in your Records and reports.`
            )}
          </p>
          <Button
            type="button"
            variant="danger"
            size="lg"
            fullWidth
            disabled={busy}
            onClick={handleConfirmArchive}
          >
            <Icon name="trash" />
            <span>{t(lang, 'Oo, itago ang paninda', 'Yes, archive product')}</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled={busy}
            onClick={() => setArchiveConfirmOpen(false)}
          >
            {t(lang, 'Kanselahin', 'Cancel')}
          </Button>
        </div>
      </BottomSheet>

      {/* Dagdag na stock BottomSheet */}
      <BottomSheet
        open={Boolean(restockRow)}
        onClose={() => setRestockProductId(null)}
        title={t(lang, 'Dagdag na stock', 'Add stock')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        {restockRow && (
          <form className="kw-stack" onSubmit={handleSubmitRestock} noValidate>
            <div className="kw-row">
              <span className="kw-product-row-pic">
                <PackArt artId={restockRow.product.artId} />
              </span>
              <div className="kw-product-row-text kw-grow">
                <span className="kw-product-name">{restockRow.product.name}</span>
                <span className="kw-product-meta num">
                  {t(
                    lang,
                    `Kasalukuyang natitira: ${formatUnits(Math.max(0, restockRow.actualLeft), lang)}`,
                    `Currently left: ${formatUnits(Math.max(0, restockRow.actualLeft), lang)}`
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

            <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy}>
              {t(lang, 'Idagdag sa stock', 'Add to stock')}
            </Button>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
