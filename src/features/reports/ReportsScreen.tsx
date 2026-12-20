import { useMemo, useState } from 'react';
import type { ShopStateBundle } from '../../db/repository';
import { serializeReportCsv } from '../../domain/backup';
import { computeReportPeriod } from '../../domain/calculations';
import { addDays, formatDateRange } from '../../domain/calendar';
import { formatPeso } from '../../domain/money';
import type { Language, ReportBar } from '../../domain/types';
import { PackArt } from '../../design/artwork';
import { BottomSheet, Button, ProgressBar } from '../../design/components';
import { Icon } from '../../design/icons';
import { formatUnits, t } from '../../i18n/copy';

export interface ReportsScreenProps {
  bundle: ShopStateBundle;
  lang: Language;
  todayKey: string;
  onBack: () => void;
  onAnnounce: (msg: string) => void;
}

type ReportSpan = 1 | 7 | 30;

const SPAN_OPTIONS: Array<{ span: ReportSpan; fil: string; en: string }> = [
  { span: 1, fil: '1 araw', en: '1 day' },
  { span: 7, fil: '7 araw', en: '7 days' },
  { span: 30, fil: '30 araw', en: '30 days' },
];

function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface BarGeometry {
  index: number;
  bar: ReportBar;
  slotX: number;
  slotWidth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  labelX: number;
  isNegative: boolean;
}

function computeChartGeometry(bars: ReportBar[]): {
  zeroY: number;
  items: BarGeometry[];
} {
  const viewWidth = 320;
  const padX = 8;
  const plotTop = 14;
  const plotBottom = 112;
  const plotHeight = plotBottom - plotTop;
  const usableWidth = viewWidth - padX * 2;

  if (bars.length === 0) {
    return { zeroY: plotBottom, items: [] };
  }

  let maxPos = 0;
  let maxNeg = 0;
  for (const b of bars) {
    if (b.profitCentavos > maxPos) maxPos = b.profitCentavos;
    if (b.profitCentavos < 0 && -b.profitCentavos > maxNeg) {
      maxNeg = -b.profitCentavos;
    }
  }

  let zeroY = plotBottom;
  let scale = 0;

  if (maxPos === 0 && maxNeg === 0) {
    zeroY = plotBottom - 4;
    scale = 0;
  } else if (maxNeg === 0) {
    zeroY = plotBottom;
    scale = plotHeight / maxPos;
  } else if (maxPos === 0) {
    zeroY = plotTop + 4;
    scale = (plotBottom - zeroY) / maxNeg;
  } else {
    const totalRange = maxPos + maxNeg;
    zeroY = plotTop + (maxPos / totalRange) * plotHeight;
    scale = plotHeight / totalRange;
  }

  const slotWidth = usableWidth / bars.length;
  const barWidth = Math.min(30, Math.max(12, slotWidth * 0.6));

  const items: BarGeometry[] = bars.map((bar, index) => {
    const slotX = padX + index * slotWidth;
    const x = slotX + (slotWidth - barWidth) / 2;
    const labelX = slotX + slotWidth / 2;
    const isNegative = bar.profitCentavos < 0;
    const rawHeight = Math.abs(bar.profitCentavos) * scale;
    const height = bar.profitCentavos === 0 ? 2 : Math.max(4, rawHeight);
    const y = isNegative ? zeroY : zeroY - height;

    return {
      index,
      bar,
      slotX,
      slotWidth,
      x,
      y,
      width: barWidth,
      height,
      labelX,
      isNegative,
    };
  });

  return { zeroY, items };
}

export function ReportsScreen({
  bundle,
  lang,
  todayKey,
  onBack,
  onAnnounce,
}: ReportsScreenProps) {
  const [span, setSpan] = useState<ReportSpan>(7);
  const [periodOffset, setPeriodOffset] = useState(0);
  const [selectedBarIdx, setSelectedBarIdx] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportSpan, setExportSpan] = useState<ReportSpan>(7);

  const endDate = useMemo(
    () => addDays(todayKey, -periodOffset * span),
    [todayKey, periodOffset, span]
  );

  const report = useMemo(
    () =>
      computeReportPeriod({
        endDate,
        span,
        products: bundle.products,
        sales: bundle.sales,
        puhunanEntries: bundle.puhunanEntries,
        expenses: bundle.expenses,
        stockMovements: bundle.stockMovements,
      }),
    [
      endDate,
      span,
      bundle.products,
      bundle.sales,
      bundle.puhunanEntries,
      bundle.expenses,
      bundle.stockMovements,
    ]
  );

  const exportEndDate = useMemo(
    () => (exportSpan === span ? endDate : todayKey),
    [exportSpan, span, endDate, todayKey]
  );

  const exportReport = useMemo(
    () =>
      computeReportPeriod({
        endDate: exportEndDate,
        span: exportSpan,
        products: bundle.products,
        sales: bundle.sales,
        puhunanEntries: bundle.puhunanEntries,
        expenses: bundle.expenses,
        stockMovements: bundle.stockMovements,
      }),
    [
      exportEndDate,
      exportSpan,
      bundle.products,
      bundle.sales,
      bundle.puhunanEntries,
      bundle.expenses,
      bundle.stockMovements,
    ]
  );

  const activeBarIdx = useMemo(() => {
    if (report.bars.length === 0) return -1;
    if (selectedBarIdx !== null && selectedBarIdx >= 0 && selectedBarIdx < report.bars.length) {
      return selectedBarIdx;
    }
    return report.bars.length - 1;
  }, [report.bars.length, selectedBarIdx]);

  const selectedBar = activeBarIdx >= 0 ? report.bars[activeBarIdx] : null;
  const chart = useMemo(() => computeChartGeometry(report.bars), [report.bars]);

  const maxBestSellerPacks = useMemo(
    () => report.bestSellers.reduce((max, row) => Math.max(max, row.packsSold), 1),
    [report.bestSellers]
  );

  const isLoss = report.profitCentavos < 0;
  const shopName = bundle.preferences?.shopName ?? 'Kwenta';

  const isExportEmpty =
    exportReport.totalPacksSold === 0 &&
    exportReport.totalPuhunanCentavos === 0 &&
    exportReport.totalExpensesCentavos === 0;

  const handleSelectSpan = (nextSpan: ReportSpan) => {
    setSpan(nextSpan);
    setPeriodOffset(0);
    setSelectedBarIdx(null);
  };

  const handlePrevPeriod = () => {
    setPeriodOffset((prev) => prev + 1);
    setSelectedBarIdx(null);
  };

  const handleNextPeriod = () => {
    if (periodOffset === 0) return;
    setPeriodOffset((prev) => Math.max(0, prev - 1));
    setSelectedBarIdx(null);
  };

  const handleOpenExport = () => {
    setExportSpan(span);
    setExportOpen(true);
  };

  const handleDownloadCsv = () => {
    if (isExportEmpty) return;
    const csv = serializeReportCsv(exportReport, shopName, lang);
    const filename = `Kwenta-${exportReport.endDate}.csv`;
    triggerCsvDownload(filename, csv);
    setExportOpen(false);
    onAnnounce(
      t(
        lang,
        `Nai-save ang CSV na ${filename}.`,
        `Saved CSV report ${filename}.`
      )
    );
  };

  return (
    <div className="kw-stack">
      <div className="kw-section-top">
        <div className="kw-row">
          <button
            type="button"
            className="kw-icon-btn"
            onClick={onBack}
            aria-label={t(lang, 'Bumalik', 'Back')}
          >
            <Icon name="back" />
          </button>
          <div>
            <h1>{t(lang, 'Ulat', 'Reports')}</h1>
            <p className="kw-sub">{shopName}</p>
          </div>
        </div>
      </div>

      {/* Period segmented selector */}
      <div
        className="kw-segmented"
        role="group"
        aria-label={t(lang, 'Saklaw ng ulat', 'Report period')}
      >
        {SPAN_OPTIONS.map((opt) => {
          const active = span === opt.span;
          return (
            <button
              key={opt.span}
              type="button"
              className={active ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
              aria-pressed={active}
              onClick={() => handleSelectSpan(opt.span)}
            >
              {active && <Icon name="check" />}
              <span>{t(lang, opt.fil, opt.en)}</span>
            </button>
          );
        })}
      </div>

      {/* Previous / Next period navigation */}
      <div className="kw-period-nav">
        <button
          type="button"
          className="kw-icon-btn"
          onClick={handlePrevPeriod}
          aria-label={t(lang, 'Nakaraang panahon', 'Previous period')}
        >
          <Icon name="prev" />
        </button>
        <div className="kw-period-label">
          {formatDateRange(report.startDate, report.endDate, lang)}
        </div>
        <button
          type="button"
          className="kw-icon-btn"
          onClick={handleNextPeriod}
          disabled={periodOffset === 0}
          aria-label={t(lang, 'Susunod na panahon', 'Next period')}
        >
          <Icon name="next" />
        </button>
      </div>

      {/* KPI summary card */}
      <section
        className={isLoss ? 'kw-hero kw-hero--loss' : 'kw-hero'}
        aria-label={t(lang, 'Buod ng kita', 'Profit summary')}
      >
        <div className="kw-hero-lead">
          <div className="kw-hero-eyebrow">
            <span className="kw-row">
              {isLoss && <Icon name="info" />}
              <span>
                {isLoss
                  ? t(lang, 'Lugi', 'Loss')
                  : t(lang, 'Kita', 'Profit')}
              </span>
            </span>
            <span className="num">{formatUnits(report.totalPacksSold, lang)}</span>
          </div>
          <div className="kw-hero-amount num">{formatPeso(report.profitCentavos)}</div>
          <p className="kw-hero-hint">
            {isLoss
              ? t(
                  lang,
                  'Mas malaki ang puhunan at gastos kaysa benta sa petsang ito.',
                  'Capital and expenses exceeded sales in this period.'
                )
              : t(
                  lang,
                  'Benta bawas kabuuang puhunan at iba pang gastos.',
                  'Sales minus overall capital and other expenses.'
                )}
          </p>
        </div>
        <div className="kw-hero-stats">
          <div className="kw-hero-stat">
            <span className="kw-hero-stat-label">
              {t(lang, 'Kabuuang benta', 'Total sales')}
            </span>
            <span className="kw-hero-stat-value num">
              {formatPeso(report.totalSalesCentavos)}
            </span>
          </div>
          <div className="kw-hero-stat">
            <span className="kw-hero-stat-label">
              {t(lang, 'Nabentang packs', 'Packs sold')}
            </span>
            <span className="kw-hero-stat-value num">
              {formatUnits(report.totalPacksSold, lang)}
            </span>
          </div>
        </div>
      </section>

      {/* Interactive pure-SVG Profit Trend chart (7-day and 30-day only) */}
      {span > 1 && report.bars.length > 0 && (
        <section className="kw-chart-wrap" aria-label={t(lang, 'Takbo ng kita', 'Profit trend')}>
          <div className="kw-section-top">
            <h2>
              {span === 30
                ? t(lang, 'Kita kada 5 araw', 'Profit per 5 days')
                : t(lang, 'Kita kada araw', 'Profit per day')}
            </h2>
            {selectedBar && (
              <span
                className={
                  selectedBar.profitCentavos < 0
                    ? 'kw-sub num kw-text-bad'
                    : 'kw-sub num kw-text-leaf'
                }
              >
                {formatDateRange(selectedBar.startDate, selectedBar.endDate, lang)}
                {' · '}
                {selectedBar.profitCentavos < 0
                  ? `${t(lang, 'Lugi', 'Loss')} ${formatPeso(selectedBar.profitCentavos)}`
                  : formatPeso(selectedBar.profitCentavos)}
              </span>
            )}
          </div>

          <svg
            viewBox="0 0 320 140"
            className="kw-chart-svg"
            role="group"
            aria-label={
              span === 30
                ? t(lang, 'Tsart ng kita kada 5 araw', 'Profit per 5 days chart')
                : t(lang, 'Tsart ng kita kada araw', 'Profit per day chart')
            }
          >
            <line
              x1="8"
              y1={chart.zeroY}
              x2="312"
              y2={chart.zeroY}
              className="kw-chart-axis"
            />
            {chart.items.map((item) => {
              const isSelected = item.index === activeBarIdx;
              const barRangeLabel = formatDateRange(
                item.bar.startDate,
                item.bar.endDate,
                lang
              );
              const barStatusLabel =
                item.bar.profitCentavos < 0
                  ? `${t(lang, 'Lugi', 'Loss')} ${formatPeso(item.bar.profitCentavos)}`
                  : `${t(lang, 'Kita', 'Profit')} ${formatPeso(item.bar.profitCentavos)}`;

              return (
                <g
                  key={`${item.bar.startDate}-${item.bar.endDate}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${barRangeLabel}: ${barStatusLabel}`}
                  onClick={() => setSelectedBarIdx(item.index)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedBarIdx(item.index);
                    }
                  }}
                >
                  <rect
                    x={item.slotX}
                    y="10"
                    width={item.slotWidth}
                    height="126"
                    fill="transparent"
                  />
                  <rect
                    x={item.x}
                    y={item.y}
                    width={item.width}
                    height={item.height}
                    rx="4"
                    fill={isSelected ? 'var(--mango)' : undefined}
                    className={
                      isSelected
                        ? undefined
                        : item.isNegative
                          ? 'kw-chart-bar kw-chart-bar--neg'
                          : 'kw-chart-bar'
                    }
                  />
                  <text x={item.labelX} y="132" className="kw-chart-label">
                    {item.bar.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>
      )}

      {/* Financial breakdown card (Option B: Overall Puhunan only) */}
      <section className="kw-card" aria-label={t(lang, 'Detalye ng kwenta', 'Financial breakdown')}>
        <h2>{t(lang, 'Detalye ng kwenta', 'Breakdown')}</h2>
        <div>
          <div className="kw-receipt-row">
            <span>{t(lang, 'Kabuuang benta', 'Total sales')}</span>
            <strong className="num">{formatPeso(report.totalSalesCentavos)}</strong>
          </div>
          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Kabuuang puhunan', 'Total capital (puhunan)')}</span>
            <span className="num">{formatPeso(report.totalPuhunanCentavos)}</span>
          </div>
          <div className="kw-receipt-row kw-receipt-row--muted">
            <span>{t(lang, 'Iba pang gastos', 'Other expenses')}</span>
            <span className="num">{formatPeso(report.totalExpensesCentavos)}</span>
          </div>
          {report.totalSpoiledPacks > 0 && (
            <div className="kw-receipt-row kw-receipt-row--muted">
              <span>{t(lang, 'Nasira', 'Spoiled')}</span>
              <span className="num">{formatUnits(report.totalSpoiledPacks, lang)}</span>
            </div>
          )}
          <div
            className={
              isLoss
                ? 'kw-receipt-row kw-receipt-row--total kw-receipt-row--loss'
                : 'kw-receipt-row kw-receipt-row--total'
            }
          >
            <span className="kw-row">
              {isLoss && <Icon name="info" />}
              <span>
                {isLoss ? t(lang, 'Lugi', 'Loss') : t(lang, 'Kita', 'Profit')}
              </span>
            </span>
            <span className="num">{formatPeso(report.profitCentavos)}</span>
          </div>
        </div>
      </section>

      {/* Best sellers ranked by packs sold */}
      <section className="kw-card" aria-label={t(lang, 'Pinakamabenta', 'Best sellers')}>
        <h2>{t(lang, 'Pinakamabenta', 'Best sellers')}</h2>
        {report.bestSellers.length === 0 ? (
          <p className="kw-sub">
            {t(
              lang,
              'Walang benta sa mga petsang ito.',
              'No sales recorded for these dates.'
            )}
          </p>
        ) : (
          <div className="kw-stack">
            {report.bestSellers.map((item) => (
              <div key={item.productId} className="kw-best-seller-row">
                <div className="kw-best-seller-top">
                  <div className="kw-record-main">
                    <div className="kw-product-row-pic">
                      <PackArt
                        artId={item.artId}
                        imageDataUrl={item.imageDataUrl}
                        alt={item.productName}
                      />
                    </div>
                    <div className="kw-product-row-text">
                      <span className="kw-product-name">{item.productName}</span>
                      <span className="kw-product-meta num">
                        {formatUnits(item.packsSold, lang)}
                      </span>
                    </div>
                  </div>
                  <strong className="kw-record-amount num">
                    {formatPeso(item.salesCentavos)}
                  </strong>
                </div>
                <ProgressBar
                  value={item.packsSold}
                  max={maxBestSellerPacks}
                  label={`${item.productName}: ${formatUnits(item.packsSold, lang)}`}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Export CSV action */}
      <Button variant="secondary" size="lg" fullWidth onClick={handleOpenExport}>
        <Icon name="download" />
        <span>{t(lang, 'I-export ang ulat (CSV)', 'Export report (CSV)')}</span>
      </Button>

      {/* Export CSV BottomSheet */}
      <BottomSheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={t(lang, 'I-export ang ulat', 'Export report')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <div
          className="kw-segmented"
          role="group"
          aria-label={t(lang, 'Pumili ng saklaw ng CSV', 'Choose CSV period')}
        >
          {SPAN_OPTIONS.map((opt) => {
            const active = exportSpan === opt.span;
            return (
              <button
                key={opt.span}
                type="button"
                className={active ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
                aria-pressed={active}
                onClick={() => setExportSpan(opt.span)}
              >
                {active && <Icon name="check" />}
                <span>{t(lang, opt.fil, opt.en)}</span>
              </button>
            );
          })}
        </div>

        <p className="kw-period-label">
          {formatDateRange(exportReport.startDate, exportReport.endDate, lang)}
        </p>

        <div className="kw-card">
          <div className="kw-receipt-row">
            <span>{t(lang, 'Nabenta', 'Sold')}</span>
            <strong className="num">{formatUnits(exportReport.totalPacksSold, lang)}</strong>
          </div>
          <div className="kw-receipt-row">
            <span>{t(lang, 'Benta', 'Sales')}</span>
            <strong className="num">{formatPeso(exportReport.totalSalesCentavos)}</strong>
          </div>
          <div className="kw-receipt-row">
            <span>{t(lang, 'Puhunan', 'Capital (puhunan)')}</span>
            <strong className="num">{formatPeso(exportReport.totalPuhunanCentavos)}</strong>
          </div>
          <div
            className={
              exportReport.profitCentavos < 0
                ? 'kw-receipt-row kw-receipt-row--total kw-receipt-row--loss'
                : 'kw-receipt-row kw-receipt-row--total'
            }
          >
            <span>
              {exportReport.profitCentavos < 0
                ? t(lang, 'Lugi', 'Loss')
                : t(lang, 'Kita', 'Profit')}
            </span>
            <span className="num">{formatPeso(exportReport.profitCentavos)}</span>
          </div>
        </div>

        {isExportEmpty && (
          <div className="kw-banner kw-banner--warn" role="status">
            <Icon name="info" />
            <span className="kw-banner-text">
              {t(
                lang,
                'Walang tala sa napiling petsa kaya walang mai-export na CSV.',
                'There are no records for these dates to export.'
              )}
            </span>
          </div>
        )}

        <p className="kw-sub">
          {t(
            lang,
            'Para sa Excel o Google Sheets lang ang CSV file. Gumamit ng .kwenta backup file sa Settings kung ibabalik ang buong tindahan.',
            'CSV files are for Excel or Google Sheets only. Use a .kwenta backup file in Settings to restore your shop.'
          )}
        </p>

        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={isExportEmpty}
          onClick={handleDownloadCsv}
        >
          <Icon name="download" />
          <span>{t(lang, 'I-save ang CSV', 'Save CSV')}</span>
        </Button>
      </BottomSheet>
    </div>
  );
}
