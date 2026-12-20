import { useEffect, useMemo, useState } from 'react';
import {
  commitClosingCount,
  reopenClosingCount,
  startNextBusinessDay,
  type ShopStateBundle,
} from '../../db/repository';
import { PackArt } from '../../design/artwork';
import { Button, ScallopedReceipt, Stepper } from '../../design/components';
import { Icon } from '../../design/icons';
import { validateAndComputeClosing } from '../../domain/calculations';
import { addDays, formatDateWithWeekday } from '../../domain/calendar';
import { formatPeso } from '../../domain/money';
import type {
  ClosingProductError,
  ClosingProductInput,
  DaySnapshot,
  Language,
} from '../../domain/types';
import { formatUnits, t } from '../../i18n/copy';

export interface ClosingFlowProps {
  bundle: ShopStateBundle;
  snapshot: DaySnapshot;
  lang: Language;
  realTodayKey: string;
  onRefresh: () => Promise<void>;
  onAnnounce: (msg: string) => void;
  onBackToToday: () => void;
  onOpenReports: () => void;
}

type ClosingStep = 'count' | 'review' | 'finished';

interface DraftValues {
  actualLeft: number;
  closingAdd: number;
  closingWaste: number;
}

function buildInitialDrafts(snapshot: DaySnapshot): Record<string, DraftValues> {
  const map: Record<string, DraftValues> = {};
  for (const p of snapshot.products) {
    map[p.product.id] = {
      actualLeft: Math.max(0, p.actualLeft),
      closingAdd: Math.max(0, p.closingRestocked),
      closingWaste: Math.max(0, p.closingSpoiled),
    };
  }
  return map;
}

function formatClosingError(err: ClosingProductError, lang: Language): string {
  if (err.code === 'actual_exceeds_expected') {
    const extra = formatUnits(err.discrepancyPacks ?? 0, lang);
    return t(
      lang,
      `${err.productName} — Higit ng ${extra} sa inaasahan ang natira. Suriin ang dagdag na stock, naitalang benta, o ang bilang.`,
      `${err.productName} — Remaining count is ${extra} above expected. Check restocks, logged sales, or your count.`
    );
  }
  if (err.code === 'spoilage_exceeds_stock') {
    return t(
      lang,
      `${err.productName} — Sobra ang bilang ng nasira. Suriin ang dagdag na stock.`,
      `${err.productName} — Spoiled packs exceed available stock. Check restocks or spoilage count.`
    );
  }
  return t(
    lang,
    `${err.productName} — Gumamit ng buong bilang (0 o higit pa).`,
    `${err.productName} — Enter a whole number (0 or more).`
  );
}

function parseWholeInput(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return 0;
  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isNaN(parsed)) return -1;
  return Math.min(9999, parsed);
}

export function ClosingFlow({
  bundle,
  snapshot,
  lang,
  realTodayKey,
  onRefresh,
  onAnnounce,
  onBackToToday,
  onOpenReports,
}: ClosingFlowProps) {
  const [step, setStep] = useState<ClosingStep>(
    snapshot.isClosed ? 'finished' : 'count'
  );
  const [drafts, setDrafts] = useState<Record<string, DraftValues>>(() =>
    buildInitialDrafts(snapshot)
  );
  const [showExtras, setShowExtras] = useState<boolean>(() =>
    snapshot.products.some(
      (p) => p.closingRestocked > 0 || p.closingSpoiled > 0
    )
  );
  const [showSoldBreakdown, setShowSoldBreakdown] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setDrafts(buildInitialDrafts(snapshot));
    setShowExtras(
      snapshot.products.some(
        (p) => p.closingRestocked > 0 || p.closingSpoiled > 0
      )
    );
    setStep(snapshot.isClosed ? 'finished' : 'count');
    setSubmitError(null);
  }, [snapshot.businessDate]);

  const draftInputs = useMemo<ClosingProductInput[]>(() => {
    return snapshot.products.map((p) => {
      const current = drafts[p.product.id] ?? {
        actualLeft: Math.max(0, p.actualLeft),
        closingAdd: Math.max(0, p.closingRestocked),
        closingWaste: Math.max(0, p.closingSpoiled),
      };
      return {
        productId: p.product.id,
        actualLeft: current.actualLeft,
        closingAdd: current.closingAdd,
        closingWaste: current.closingWaste,
      };
    });
  }, [snapshot.products, drafts]);

  const evaluation = useMemo(
    () => validateAndComputeClosing(snapshot, draftInputs),
    [snapshot, draftInputs]
  );

  const errorByProduct = useMemo(() => {
    const map = new Map<string, ClosingProductError>();
    for (const err of evaluation.errors) {
      if (!map.has(err.productId)) {
        map.set(err.productId, err);
      }
    }
    return map;
  }, [evaluation.errors]);

  const updateDraft = (productId: string, patch: Partial<DraftValues>) => {
    setDrafts((prev) => {
      const existing = prev[productId] ?? {
        actualLeft: 0,
        closingAdd: 0,
        closingWaste: 0,
      };
      return {
        ...prev,
        [productId]: { ...existing, ...patch },
      };
    });
  };

  const handleConfirmClose = async () => {
    if (submitting || !evaluation.valid) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await commitClosingCount({
        businessDate: snapshot.businessDate,
        inputs: draftInputs,
      });
      await onRefresh();
      setStep('finished');
      onAnnounce(
        t(
          lang,
          'Tapos na ang araw at na-save ang bilang.',
          'Day finished and closing count saved.'
        )
      );
    } catch {
      setSubmitError(
        t(
          lang,
          'Hindi ma-save ang pagsara ng araw. Pakisubukan muli.',
          'Could not save the closing count. Please try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopen = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await reopenClosingCount(snapshot.businessDate);
      await onRefresh();
      setDrafts(buildInitialDrafts(snapshot));
      setShowExtras(
        snapshot.products.some(
          (p) => p.closingRestocked > 0 || p.closingSpoiled > 0
        )
      );
      setStep('count');
      onAnnounce(
        t(
          lang,
          'Binuksan muli ang araw para baguhin ang bilang.',
          'Day reopened so you can edit the count.'
        )
      );
    } catch {
      setSubmitError(
        t(
          lang,
          'Hindi mabuksan muli ang araw. Pakisubukan muli.',
          'Could not reopen the day. Please try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNextDay = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const nextDate =
        realTodayKey > snapshot.businessDate
          ? realTodayKey
          : addDays(snapshot.businessDate, 1);
      await startNextBusinessDay({
        fromDate: snapshot.businessDate,
        toDate: nextDate,
      });
      await onRefresh();
      onAnnounce(
        t(
          lang,
          'Nagsimula na ang bagong araw ng tindahan.',
          'Started the next business day.'
        )
      );
      onBackToToday();
    } catch {
      setSubmitError(
        t(
          lang,
          'Hindi masimulan ang susunod na araw. Pakisubukan muli.',
          'Could not start the next day. Please try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const shopName = bundle.preferences?.shopName ?? 'Kwenta';
  const dateLabel = formatDateWithWeekday(snapshot.businessDate, lang);

  if (step === 'finished') {
    const isLoss = snapshot.profitCentavos < 0;

    return (
      <div className="kw-stack">
        <div className="kw-backup-hero">
          <div className="kw-row">
            <Icon name="tick" className="kw-text-leaf" />
            <Icon name="sparkle" className="kw-text-leaf" />
          </div>
          <h2>{t(lang, 'Tapos na ang araw', 'Day finished')}</h2>
          <p className="kw-sub">{dateLabel}</p>
        </div>

        <ScallopedReceipt>
          <div className="kw-receipt-cap">
            <span className="kw-receipt-stamp">
              <Icon name="receipt" />
              <span>{shopName}</span>
            </span>
            <span className="kw-sub">{dateLabel}</span>
          </div>

          <button
            type="button"
            className="kw-faq-summary"
            aria-expanded={showSoldBreakdown}
            onClick={() => setShowSoldBreakdown((v) => !v)}
          >
            <span>
              {t(lang, 'Nabenta', 'Sold')}{' '}
              <span className="num">
                {formatUnits(snapshot.totalPacksSold, lang)}
              </span>
            </span>
            <Icon name={showSoldBreakdown ? 'minus' : 'plus'} />
          </button>

          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>
              {t(lang, 'Naitala na', 'Logged')}:{' '}
              <span className="num">
                {formatUnits(snapshot.loggedPacksSold, lang)}
              </span>
            </span>
            <span>
              {t(lang, 'Dagdag sa bilang', 'From count')}:{' '}
              <span className="num">
                {formatUnits(snapshot.inferredPacksSold, lang)}
              </span>
            </span>
          </div>

          {showSoldBreakdown && snapshot.products.length > 0 && (
            <div className="kw-stack">
              {snapshot.products.map((p) => (
                <div
                  key={p.product.id}
                  className="kw-receipt-row kw-receipt-row--muted"
                >
                  <span>
                    {p.product.name} ·{' '}
                    <span className="num">
                      {formatUnits(p.totalPacksSold, lang)}
                    </span>
                  </span>
                  <span className="num">
                    {formatPeso(p.totalSalesCentavos)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="kw-receipt-row">
            <span>{t(lang, 'Kabuuang benta', 'Total sales')}</span>
            <span className="num">
              {formatPeso(snapshot.totalSalesCentavos)}
            </span>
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
                {isLoss ? t(lang, 'Lugi', 'Loss') : t(lang, 'Kita', 'Profit')}
              </span>
            </span>
            <span className="num">{formatPeso(snapshot.profitCentavos)}</span>
          </div>
        </ScallopedReceipt>

        <div className="kw-banner kw-banner--info" role="status">
          <Icon name="box" />
          <span className="kw-banner-text">
            {t(
              lang,
              `${formatUnits(snapshot.totalRemainingPacks, lang)} ang panimulang stock mo bukas.`,
              `${formatUnits(snapshot.totalRemainingPacks, lang)} will be your opening stock tomorrow.`
            )}
          </span>
        </div>

        {submitError && (
          <div className="kw-banner kw-banner--error" role="alert">
            <Icon name="info" />
            <span className="kw-banner-text">{submitError}</span>
          </div>
        )}

        <div className="kw-stack">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={submitting}
            onClick={() => void handleStartNextDay()}
          >
            <Icon name="arrow" />
            <span>
              {t(lang, 'Simulan ang susunod na araw', 'Start next day')}
            </span>
          </Button>
          <Button
            variant="secondary"
            fullWidth
            disabled={submitting}
            onClick={onOpenReports}
          >
            <Icon name="chart" />
            <span>{t(lang, 'Mga ulat', 'Reports')}</span>
          </Button>
          <Button
            variant="ghost"
            fullWidth
            disabled={submitting}
            onClick={() => void handleReopen()}
          >
            <Icon name="edit" />
            <span>{t(lang, 'Buksan muli ang araw', 'Reopen day')}</span>
          </Button>
        </div>
      </div>
    );
  }

  if (step === 'review') {
    const isLoss = evaluation.profitCentavos < 0;

    return (
      <div className="kw-stack">
        <div className="kw-section-top">
          <div className="kw-row">
            <button
              type="button"
              className="kw-icon-btn"
              onClick={() => setStep('count')}
              aria-label={t(lang, 'Bumalik sa bilang', 'Back to count')}
            >
              <Icon name="back" />
            </button>
            <div>
              <h2>{t(lang, 'Buod ng araw', 'Day summary')}</h2>
              <p className="kw-sub">{dateLabel}</p>
            </div>
          </div>
          <span className="kw-stock-badge num">2 / 2</span>
        </div>

        <ScallopedReceipt>
          <div className="kw-receipt-cap">
            <span className="kw-receipt-stamp">
              <Icon name="receipt" />
              <span>{shopName}</span>
            </span>
            <span className="kw-sub">{dateLabel}</span>
          </div>

          <button
            type="button"
            className="kw-faq-summary"
            aria-expanded={showSoldBreakdown}
            onClick={() => setShowSoldBreakdown((v) => !v)}
          >
            <span>
              {t(lang, 'Nabenta', 'Sold')}{' '}
              <span className="num">
                {formatUnits(evaluation.totalPacksSold, lang)}
              </span>
            </span>
            <Icon name={showSoldBreakdown ? 'minus' : 'plus'} />
          </button>

          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>
              {t(lang, 'Naitala na', 'Logged')}:{' '}
              <span className="num">
                {formatUnits(evaluation.loggedPacksSold, lang)}
              </span>
            </span>
            <span>
              {t(lang, 'Dagdag sa bilang', 'From count')}:{' '}
              <span className="num">
                {formatUnits(evaluation.inferredPacksSold, lang)}
              </span>
            </span>
          </div>

          {showSoldBreakdown && evaluation.rows.length > 0 && (
            <div className="kw-stack">
              {evaluation.rows.map((row) => (
                <div
                  key={row.product.id}
                  className="kw-receipt-row kw-receipt-row--muted"
                >
                  <span>
                    {row.product.name} ·{' '}
                    <span className="num">
                      {formatUnits(row.totalPacksSold, lang)}
                    </span>
                  </span>
                  <span className="num">
                    {formatPeso(row.totalSalesCentavos)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="kw-receipt-row">
            <span>{t(lang, 'Kabuuang benta', 'Total sales')}</span>
            <span className="num">
              {formatPeso(evaluation.totalSalesCentavos)}
            </span>
          </div>

          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Kabuuang puhunan', 'Total capital')}</span>
            <span className="num">
              {evaluation.totalPuhunanCentavos > 0
                ? formatPeso(-evaluation.totalPuhunanCentavos)
                : formatPeso(0)}
            </span>
          </div>

          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Iba pang gastos', 'Other expenses')}</span>
            <span className="num">
              {evaluation.totalExpensesCentavos > 0
                ? formatPeso(-evaluation.totalExpensesCentavos)
                : formatPeso(0)}
            </span>
          </div>

          {evaluation.totalSpoiledPacks > 0 && (
            <div className="kw-receipt-row kw-receipt-row--muted">
              <span>{t(lang, 'Nasirang paninda', 'Spoiled stock')}</span>
              <span className="num">
                {formatUnits(evaluation.totalSpoiledPacks, lang)}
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
                {isLoss ? t(lang, 'Lugi', 'Loss') : t(lang, 'Kita', 'Profit')}
              </span>
            </span>
            <span className="num">{formatPeso(evaluation.profitCentavos)}</span>
          </div>
        </ScallopedReceipt>

        {evaluation.inferredPacksSold > 0 && (
          <div className="kw-banner kw-banner--warn" role="note">
            <Icon name="info" />
            <span className="kw-banner-text">
              {t(
                lang,
                `Tiyaking nabenta sa regular na presyo ang ${formatUnits(evaluation.inferredPacksSold, lang)} na galing sa bilang.`,
                `Make sure the ${formatUnits(evaluation.inferredPacksSold, lang)} inferred from your count were sold at regular price.`
              )}
            </span>
          </div>
        )}

        {submitError && (
          <div className="kw-banner kw-banner--error" role="alert">
            <Icon name="info" />
            <span className="kw-banner-text">{submitError}</span>
          </div>
        )}

        <div className="kw-stack">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={submitting || !evaluation.valid}
            onClick={() => void handleConfirmClose()}
          >
            <Icon name="check" />
            <span>
              {submitting
                ? t(lang, 'Sine-save...', 'Saving...')
                : t(lang, 'Tapusin ang araw', 'Finish day')}
            </span>
          </Button>
          <Button
            variant="secondary"
            fullWidth
            disabled={submitting}
            onClick={() => setStep('count')}
          >
            <span>{t(lang, 'Baguhin ang bilang', 'Edit count')}</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="kw-stack">
      <div className="kw-section-top">
        <div className="kw-row">
          <button
            type="button"
            className="kw-icon-btn"
            onClick={onBackToToday}
            aria-label={t(lang, 'Bumalik sa Ngayon', 'Back to Today')}
          >
            <Icon name="back" />
          </button>
          <div>
            <h2>{t(lang, 'Bilangin ang natira', 'Count remaining')}</h2>
            <p className="kw-sub">{dateLabel}</p>
          </div>
        </div>
        <span className="kw-stock-badge num">1 / 2</span>
      </div>

      {snapshot.loggedPacksSold === 0 && (
        <div className="kw-banner kw-banner--info" role="note">
          <Icon name="info" />
          <span className="kw-banner-text">
            {t(
              lang,
              'Wala pang naitalang benta. Ilagay kung ilang pack ang natira sa bawat paninda.',
              'No sales logged yet. Enter how many packs are left for each product.'
            )}
          </span>
        </div>
      )}

      {evaluation.rows.length === 0 ? (
        <div className="kw-empty">
          <Icon name="box" />
          <p>
            {t(
              lang,
              'Walang aktibong paninda na bibilangin.',
              'No active products to count.'
            )}
          </p>
          <Button variant="secondary" size="sm" onClick={onBackToToday}>
            <span>{t(lang, 'Bumalik', 'Go back')}</span>
          </Button>
        </div>
      ) : (
        <div className="kw-stack">
          {evaluation.rows.map((row) => {
            const draft = drafts[row.product.id] ?? {
              actualLeft: row.actualLeft,
              closingAdd: row.closingAdd,
              closingWaste: row.closingWaste,
            };
            const rowErr = errorByProduct.get(row.product.id);

            return (
              <div
                key={row.product.id}
                className={
                  rowErr
                    ? 'kw-closing-row kw-closing-row--error'
                    : 'kw-closing-row'
                }
              >
                <div className="kw-closing-top">
                  <div className="kw-closing-product">
                    <div className="kw-product-row-pic">
                      <PackArt
                        artId={row.product.artId}
                        imageDataUrl={row.product.imageDataUrl}
                        alt={row.product.name}
                      />
                    </div>
                    <div className="kw-product-row-text">
                      <span className="kw-product-name">
                        {row.product.name}
                      </span>
                      <span className="kw-product-meta num">
                        {t(lang, 'Tantiya', 'Expected')} {row.expectedLeft}
                      </span>
                    </div>
                  </div>
                  <Stepper
                    id={`closing-left-${row.product.id}`}
                    value={draft.actualLeft}
                    min={0}
                    max={9999}
                    onChange={(next) =>
                      updateDraft(row.product.id, { actualLeft: next })
                    }
                    label={`${t(lang, 'Natira', 'Remaining')} — ${row.product.name}`}
                  />
                </div>

                {row.inferredPacksSold > 0 && !rowErr && (
                  <div className="kw-closing-metrics">
                    <span className="kw-stock-badge kw-text-leaf num">
                      <Icon name="check" />
                      <span>
                        {t(
                          lang,
                          `Dagdag na ${formatUnits(row.inferredPacksSold, lang)} · ${formatPeso(row.inferredSalesCentavos, { signed: true })}`,
                          `+${formatUnits(row.inferredPacksSold, lang)} · ${formatPeso(row.inferredSalesCentavos, { signed: true })}`
                        )}
                      </span>
                    </span>
                  </div>
                )}

                {rowErr && (
                  <div className="kw-banner kw-banner--error" role="alert">
                    <Icon name="info" />
                    <span className="kw-banner-text">
                      {formatClosingError(rowErr, lang)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          <div className="kw-card">
            <button
              type="button"
              className="kw-faq-summary"
              aria-expanded={showExtras}
              onClick={() => setShowExtras((v) => !v)}
            >
              <span>
                {t(
                  lang,
                  'May nadagdag o nasira?',
                  'Any extra stock or spoilage?'
                )}
              </span>
              <Icon name={showExtras ? 'minus' : 'plus'} />
            </button>

            {showExtras && (
              <div className="kw-stack">
                {evaluation.rows.map((row) => {
                  const draft = drafts[row.product.id] ?? {
                    actualLeft: row.actualLeft,
                    closingAdd: row.closingAdd,
                    closingWaste: row.closingWaste,
                  };
                  const addId = `closing-add-${row.product.id}`;
                  const wasteId = `closing-waste-${row.product.id}`;

                  return (
                    <div key={`extra-${row.product.id}`} className="kw-stack">
                      <span className="kw-product-name">
                        {row.product.name}
                      </span>
                      <div className="kw-closing-extras">
                        <div className="kw-field">
                          <label htmlFor={addId} className="kw-label">
                            {t(lang, 'Dagdag', 'Added')}
                          </label>
                          <input
                            id={addId}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={9999}
                            step={1}
                            className="kw-input num"
                            value={draft.closingAdd}
                            onChange={(e) =>
                              updateDraft(row.product.id, {
                                closingAdd: parseWholeInput(e.target.value),
                              })
                            }
                          />
                        </div>
                        <div className="kw-field">
                          <label htmlFor={wasteId} className="kw-label">
                            {t(lang, 'Sira', 'Spoiled')}
                          </label>
                          <input
                            id={wasteId}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={9999}
                            step={1}
                            className="kw-input num"
                            value={draft.closingWaste}
                            onChange={(e) =>
                              updateDraft(row.product.id, {
                                closingWaste: parseWholeInput(e.target.value),
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {!evaluation.valid && (
        <div className="kw-banner kw-banner--error" role="alert">
          <Icon name="info" />
          <span className="kw-banner-text">
            {t(
              lang,
              'Ayusin muna ang bilang na may babala bago magpatuloy.',
              'Fix the flagged counts above before continuing.'
            )}
          </span>
        </div>
      )}

      <div className="kw-card" role="status" aria-live="polite">
        {evaluation.valid && (
          <span className="kw-sub num">
            {evaluation.inferredPacksSold > 0
              ? t(
                  lang,
                  `Dagdag na benta ${formatPeso(evaluation.inferredSalesCentavos)} · ${evaluation.loggedPacksSold} naitala + ${evaluation.inferredPacksSold} mula sa bilang`,
                  `Additional sales ${formatPeso(evaluation.inferredSalesCentavos)} · ${evaluation.loggedPacksSold} logged + ${evaluation.inferredPacksSold} from count`
                )
              : t(
                  lang,
                  'Tugma sa naitala mong benta.',
                  'Matches your logged sales.'
                )}
          </span>
        )}
        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={!evaluation.valid}
          onClick={() => setStep('review')}
        >
          <span>{t(lang, 'Suriin ang buod', 'Review summary')}</span>
          <Icon name="arrow" />
        </Button>
      </div>
    </div>
  );
}
