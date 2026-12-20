import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  applyBackupRestore,
  exportBackupFile,
  undoLastRestore,
  type ShopStateBundle,
} from '../../db/repository';
import { parseAndValidateBackup } from '../../domain/backup';
import { computeDaySnapshot } from '../../domain/calculations';
import { formatDateShort, getManilaDateKey } from '../../domain/calendar';
import type { KwentaBackupFileV1, Language, ShopDataDump } from '../../domain/types';
import { BackupFolderArt } from '../../design/artwork';
import { Button } from '../../design/components';
import { Icon } from '../../design/icons';
import { formatUnits, t } from '../../i18n/copy';

export interface BackupScreenProps {
  bundle: ShopStateBundle;
  lang: Language;
  isWelcomeRestore?: boolean;
  onBack: () => void;
  onOpenShop: () => void;
  onOpenReports: () => void;
  onRefresh: () => Promise<void>;
  onAnnounce: (msg: string) => void;
}

type BackupSubview = 'home' | 'safety' | 'compare' | 'restored';

function triggerKwentaDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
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

function formatIsoDateInManila(iso: string | undefined, lang: Language): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatDateShort(getManilaDateKey(parsed), lang, true);
}

function computeShopSummary(data: ShopDataDump): {
  shopName: string;
  activeProductCount: number;
  remainingPacks: number;
} {
  const activeProducts = data.products.filter((p) => p.active);
  const businessDate = data.preferences.activeBusinessDate;
  const day = data.businessDays.find((d) => d.businessDate === businessDate);
  const closing = data.dailyClosings.find((c) => c.businessDate === businessDate);

  const snapshot = computeDaySnapshot({
    businessDate,
    isClosed: day?.status === 'closed',
    products: activeProducts,
    stockMovements: data.stockMovements,
    sales: data.sales,
    puhunanEntries: data.puhunanEntries,
    expenses: data.expenses,
    dailyClosing: closing,
  });

  return {
    shopName: data.preferences.shopName,
    activeProductCount: activeProducts.length,
    remainingPacks: snapshot.totalRemainingPacks,
  };
}

export function BackupScreen({
  bundle,
  lang,
  isWelcomeRestore = false,
  onBack,
  onOpenShop,
  onOpenReports,
  onRefresh,
  onAnnounce,
}: BackupScreenProps) {
  const [subview, setSubview] = useState<BackupSubview>('home');
  const [busy, setBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [pendingBackup, setPendingBackup] = useState<KwentaBackupFileV1 | null>(null);
  const [pendingFilename, setPendingFilename] = useState('');
  const [restoredShopName, setRestoredShopName] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const autoTriggeredRef = useRef(false);

  useEffect(() => {
    if (isWelcomeRestore && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      fileInputRef.current?.click();
    }
  }, [isWelcomeRestore]);

  const hasShop = Boolean(bundle.preferences && bundle.preferences.onboarded);
  const hasBackup = Boolean(
    bundle.backupMeta.lastBackupAt && bundle.backupMeta.lastBackupDataHash
  );
  const isUpToDate =
    hasBackup && bundle.backupMeta.lastBackupDataHash === bundle.currentDataHash;

  const lastBackupDateLabel = useMemo(
    () => formatIsoDateInManila(bundle.backupMeta.lastBackupAt, lang),
    [bundle.backupMeta.lastBackupAt, lang]
  );

  const currentSummary = useMemo(() => {
    if (!bundle.preferences || !bundle.preferences.onboarded) return null;
    return computeShopSummary({
      preferences: bundle.preferences,
      products: bundle.products,
      businessDays: bundle.businessDays,
      stockMovements: bundle.stockMovements,
      sales: bundle.sales,
      puhunanEntries: bundle.puhunanEntries,
      expenses: bundle.expenses,
      dailyClosings: bundle.dailyClosings,
    });
  }, [bundle]);

  const pendingSummary = useMemo(() => {
    if (!pendingBackup) return null;
    return computeShopSummary(pendingBackup.data);
  }, [pendingBackup]);

  const pendingExportDateLabel = useMemo(
    () => formatIsoDateInManila(pendingBackup?.exportedAt, lang),
    [pendingBackup?.exportedAt, lang]
  );

  const handleCreateBackup = async () => {
    if (!hasShop || busy) return;
    setBusy(true);
    setRestoreError('');
    try {
      const result = await exportBackupFile();
      const dateKey = bundle.preferences?.activeBusinessDate ?? getManilaDateKey();
      const downloadName = `Kwenta-${dateKey}.kwenta`;
      triggerKwentaDownload(downloadName, result.content);
      await onRefresh();
      const msg = t(
        lang,
        `Nagawa na ang ${downloadName}. Itago ang kopyang ito sa ligtas na lugar tulad ng Google Drive o ibang device.`,
        `Created ${downloadName}. Store this copy somewhere safe, such as Google Drive or another device.`
      );
      setBackupNotice(msg);
      onAnnounce(msg);
    } catch {
      setRestoreError(
        t(
          lang,
          'Hindi nagawa ang backup file. Pakisubukan ulit.',
          'Could not create the backup file. Please try again.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerFilePicker = () => {
    setRestoreError('');
    fileInputRef.current?.click();
  };

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    setRestoreError('');
    setBackupNotice('');
    try {
      const rawText = await file.text();
      const parsed = parseAndValidateBackup(rawText, file.size);
      if (!parsed.ok) {
        const errText = t(
          lang,
          'Hindi mabasa ang file. Walang nabago sa mga tala mo. Pumili ng ibang backup.',
          'Could not read the file. Nothing in your records was changed. Choose another backup.'
        );
        setRestoreError(errText);
        onAnnounce(errText);
        return;
      }

      setPendingBackup(parsed.backup);
      setPendingFilename(file.name);
      setSubview('compare');
    } catch {
      const errText = t(
        lang,
        'Hindi mabasa ang file. Walang nabago sa mga tala mo. Pumili ng ibang backup.',
        'Could not read the file. Nothing in your records was changed. Choose another backup.'
      );
      setRestoreError(errText);
      onAnnounce(errText);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup || busy) return;
    setBusy(true);
    setRestoreError('');
    try {
      const targetShop = pendingBackup.data.preferences.shopName;
      await applyBackupRestore(pendingBackup);
      await onRefresh();
      setRestoredShopName(targetShop);
      setPendingBackup(null);
      setPendingFilename('');
      setSubview('restored');
      onAnnounce(
        t(
          lang,
          `Naibalik na ang backup ng ${targetShop}.`,
          `Restored backup for ${targetShop}.`
        )
      );
    } catch {
      setRestoreError(
        t(
          lang,
          'Hindi naibalik ang backup. Walang nabago sa mga tala mo.',
          'Could not restore the backup. Your records were left unchanged.'
        )
      );
      setSubview('home');
    } finally {
      setBusy(false);
    }
  };

  const handleUndoRestore = async () => {
    if (!bundle.hasUndoRestore || busy) return;
    setBusy(true);
    setRestoreError('');
    try {
      await undoLastRestore();
      await onRefresh();
      setSubview('home');
      const msg = t(
        lang,
        'Naibalik ang dating mga tala bago ang pagbabalik ng backup.',
        'Restored your previous records from before the backup.'
      );
      setBackupNotice(msg);
      onAnnounce(msg);
    } catch {
      setRestoreError(
        t(
          lang,
          'Hindi ma-undo ang pagbabalik ng backup.',
          'Could not undo the restore.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleHeaderBack = () => {
    if (subview === 'safety' || subview === 'compare') {
      setPendingBackup(null);
      setPendingFilename('');
      setSubview('home');
      return;
    }
    if (subview === 'restored') {
      onOpenShop();
      return;
    }
    onBack();
  };

  return (
    <div className="kw-stack">
      <input
        ref={fileInputRef}
        type="file"
        accept=".kwenta,application/json"
        className="sr-only"
        aria-label={t(lang, 'Pumili ng .kwenta backup file', 'Choose a .kwenta backup file')}
        onChange={(e) => void handleFileSelected(e)}
      />

      {/* Top navigation header */}
      <div className="kw-section-top">
        <div className="kw-row">
          <button
            type="button"
            className="kw-icon-btn"
            onClick={handleHeaderBack}
            aria-label={t(lang, 'Bumalik', 'Back')}
          >
            <Icon name="back" />
          </button>
          <h1>
            {subview === 'safety'
              ? t(lang, 'Paano ingatan ang mga tala?', 'How to keep records safe?')
              : subview === 'compare'
                ? t(lang, 'Suriin ang backup', 'Review backup')
                : subview === 'restored'
                  ? t(lang, 'Naibalik ang backup', 'Backup restored')
                  : t(lang, 'Backup at pagbabalik', 'Backup & restore')}
          </h1>
        </div>
      </div>

      {/* Inline error alert */}
      {restoreError && (
        <div className="kw-banner kw-banner--error" role="alert">
          <Icon name="info" />
          <span className="kw-banner-text">{restoreError}</span>
        </div>
      )}

      {/* SUBVIEW: HOME */}
      {subview === 'home' && (
        <>
          <section className="kw-backup-hero" aria-label={t(lang, 'Estado ng backup', 'Backup status')}>
            <BackupFolderArt />
            <h2>
              {isWelcomeRestore
                ? t(lang, 'Ibalik mula sa backup', 'Restore from backup')
                : isUpToDate
                  ? t(lang, 'May kopya ka na', 'Backup copy created')
                  : hasBackup
                    ? t(
                        lang,
                        'May mga pagbabago mula noong huling backup',
                        'Changes since last backup'
                      )
                    : t(lang, 'Sa phone lang naka-save', 'Saved on this phone only')}
            </h2>
            <p className="kw-sub">
              {isWelcomeRestore
                ? t(
                    lang,
                    'Pumili ng .kwenta backup file para ibalik ang iyong tindahan at mga tala.',
                    'Choose a .kwenta backup file to restore your shop and records.'
                  )
                : lastBackupDateLabel
                  ? t(
                      lang,
                      `Huling gumawa ng backup file: ${lastBackupDateLabel}. Lokal na naka-save ang mga tala sa phone na ito.`,
                      `Last backup file generated: ${lastBackupDateLabel}. Your records are stored locally on this phone.`
                    )
                  : t(
                      lang,
                      'Lokal na naka-save sa phone na ito ang mga tala mo. Gumawa ng hiwalay na .kwenta backup file para may kopya ka sa ibang lugar.',
                      'Your records are stored locally on this phone. Create a separate .kwenta backup file so you have a copy elsewhere.'
                    )}
            </p>
          </section>

          {backupNotice && (
            <div className="kw-banner kw-banner--info" role="status">
              <Icon name="tick" />
              <span className="kw-banner-text">{backupNotice}</span>
            </div>
          )}

          <div className="kw-stack">
            {hasShop && !isWelcomeRestore && (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={busy}
                onClick={() => void handleCreateBackup()}
              >
                <Icon name="download" />
                <span>{t(lang, 'Gumawa ng backup', 'Create backup')}</span>
              </Button>
            )}

            <Button
              variant={isWelcomeRestore ? 'primary' : 'secondary'}
              size="lg"
              fullWidth
              disabled={busy}
              onClick={handleTriggerFilePicker}
            >
              <Icon name="folder" />
              <span>{t(lang, 'Ibalik mula sa backup', 'Restore from backup')}</span>
            </Button>
          </div>

          <section className="kw-card" aria-label={t(lang, 'Iba pang opsyon', 'More options')}>
            {hasShop && (
              <button
                type="button"
                className="kw-product-row-info"
                onClick={onOpenReports}
              >
                <span className="kw-record-icon">
                  <Icon name="file" />
                </span>
                <span className="kw-product-row-text kw-grow">
                  <span className="kw-product-name">
                    {t(lang, 'I-export ang ulat', 'Export report')}
                  </span>
                  <span className="kw-sub">
                    {t(lang, 'CSV para sa Excel o Sheets', 'CSV for Excel or Sheets')}
                  </span>
                </span>
                <Icon name="next" />
              </button>
            )}

            <div className={hasShop ? 'kw-faq-item' : undefined}>
              <button
                type="button"
                className="kw-product-row-info"
                onClick={() => setSubview('safety')}
              >
                <span className="kw-record-icon">
                  <Icon name="info" />
                </span>
                <span className="kw-product-row-text kw-grow">
                  <span className="kw-product-name">
                    {t(lang, 'Paano ingatan ang mga tala?', 'How to keep records safe?')}
                  </span>
                  <span className="kw-sub">
                    {t(
                      lang,
                      'Alamin ang pagkakaiba ng lokal na save at backup file',
                      'Learn the difference between local storage and a backup file'
                    )}
                  </span>
                </span>
                <Icon name="next" />
              </button>
            </div>
          </section>
        </>
      )}

      {/* SUBVIEW: SAFETY GUIDE */}
      {subview === 'safety' && (
        <div className="kw-stack">
          <section className="kw-card">
            <h2>{t(lang, '1. Sa telepono mo lang naka-save', '1. Saved on your phone only')}</h2>
            <p className="kw-sub">
              {t(
                lang,
                'Gumagana ang Kwenta kahit walang internet at walang account. Lahat ng benta, puhunan, gastos, at stock ay nasa browser storage lang ng teleponong ito.',
                'Kwenta works offline with no account needed. All sales, capital, expenses, and stock live only in this device’s browser storage.'
              )}
            </p>
          </section>

          <section className="kw-card kw-card--warn">
            <h2>{t(lang, '2. Puwedeng mabura kung mag-clear ng data', '2. Clearing data can erase records')}</h2>
            <p>
              {t(
                lang,
                'Kung mag-clear ka ng browser data, mag-uninstall ng browser, o mawala ang telepono, maaaring mabura ang mga tala mo.',
                'If you clear browser data, uninstall the browser, or lose your phone, your local records may be erased.'
              )}
            </p>
          </section>

          <section className="kw-card">
            <h2>{t(lang, '3. Magtago ng .kwenta backup sa ibang lugar', '3. Keep a .kwenta copy elsewhere')}</h2>
            <p className="kw-sub">
              {t(
                lang,
                'Pindutin ang “Gumawa ng backup” paminsan-minsan at i-upload ang .kwenta file sa sarili mong Google Drive, email, o ibang telepono. Huwag itong i-share sa iba dahil naglalaman ito ng tala ng tindahan mo.',
                'Tap “Create backup” regularly and save the .kwenta file to your own Google Drive, email, or another phone. Keep it private since it contains your shop records.'
              )}
            </p>
          </section>

          <section className="kw-card">
            <h2>{t(lang, '4. Para sa spreadsheet lang ang CSV', '4. CSV is for spreadsheets only')}</h2>
            <p className="kw-sub">
              {t(
                lang,
                'Ang CSV export mula sa Ulat ay para mabuksan sa Excel o Google Sheets. Gumamit ng .kwenta file kung ibabalik ang buong tindahan.',
                'CSV exports from Reports are for viewing in Excel or Google Sheets. Use a .kwenta file when restoring your shop.'
              )}
            </p>
          </section>

          <Button variant="secondary" fullWidth onClick={() => setSubview('home')}>
            <Icon name="back" />
            <span>{t(lang, 'Bumalik sa Backup', 'Back to Backup')}</span>
          </Button>
        </div>
      )}

      {/* SUBVIEW: COMPARE BEFORE RESTORE */}
      {subview === 'compare' && pendingBackup && pendingSummary && (
        <div className="kw-stack">
          <div className="kw-compare-grid">
            <section className="kw-compare-card" aria-label={t(lang, 'Nasa phone ngayon', 'On this phone now')}>
              <span className="kw-sub">
                {t(lang, 'Nasa phone ngayon', 'On this phone now')}
              </span>
              {currentSummary ? (
                <>
                  <strong>{currentSummary.shopName}</strong>
                  <span className="kw-sub num">
                    {t(
                      lang,
                      `${currentSummary.activeProductCount} paninda`,
                      `${currentSummary.activeProductCount} products`
                    )}
                  </span>
                  <span className="kw-sub num">
                    {formatUnits(currentSummary.remainingPacks, lang)}{' '}
                    {t(lang, 'natitira', 'left')}
                  </span>
                </>
              ) : (
                <>
                  <strong>{t(lang, 'Walang tindahan pa', 'No shop yet')}</strong>
                  <span className="kw-sub">
                    {t(lang, 'Walang lokal na tala', 'No local records')}
                  </span>
                </>
              )}
            </section>

            <section className="kw-compare-card" aria-label={t(lang, 'Backup file', 'Backup file')}>
              <span className="kw-sub">{t(lang, 'Backup file', 'Backup file')}</span>
              <strong>{pendingSummary.shopName}</strong>
              {pendingExportDateLabel && (
                <span className="kw-sub">{pendingExportDateLabel}</span>
              )}
              <span className="kw-sub num">
                {t(
                  lang,
                  `${pendingSummary.activeProductCount} paninda`,
                  `${pendingSummary.activeProductCount} products`
                )}
              </span>
              <span className="kw-sub num">
                {formatUnits(pendingSummary.remainingPacks, lang)}{' '}
                {t(lang, 'natitira', 'left')}
              </span>
            </section>
          </div>

          {pendingFilename && (
            <p className="kw-sub">
              {t(lang, 'Napiling file:', 'Selected file:')} <strong>{pendingFilename}</strong>
            </p>
          )}

          <section className="kw-card kw-card--warn" role="status">
            <div className="kw-row">
              <Icon name="info" />
              <strong>
                {t(
                  lang,
                  'Papalitan nito ang mga tala sa phone',
                  'This will replace the records on this phone'
                )}
              </strong>
            </div>
            <p>
              {currentSummary
                ? t(
                    lang,
                    'Mapapalitan ang kasalukuyang tindahan at mga tala sa teleponong ito ng laman ng backup file. Puwede mo pa itong i-undo agad pagkatapos.',
                    'Your current shop and records on this device will be replaced by the backup file. You can undo this right afterward.'
                  )
                : t(
                    lang,
                    'Ilalagay ng Kwenta ang tindahan at mga tala mula sa backup file sa teleponong ito.',
                    'Kwenta will load the shop and records from this backup file onto this device.'
                  )}
            </p>
          </section>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={busy}
            onClick={() => void handleConfirmRestore()}
          >
            <Icon name="tick" />
            <span>{t(lang, 'Ibalik ang backup', 'Restore backup')}</span>
          </Button>

          <Button
            variant="secondary"
            fullWidth
            disabled={busy}
            onClick={() => {
              setPendingBackup(null);
              setPendingFilename('');
              setSubview('home');
            }}
          >
            <span>{t(lang, 'Kanselahin', 'Cancel')}</span>
          </Button>
        </div>
      )}

      {/* SUBVIEW: RESTORED CONFIRMATION */}
      {subview === 'restored' && (
        <div className="kw-stack">
          <section className="kw-backup-hero" role="status">
            <span className="kw-record-icon">
              <Icon name="tick" />
            </span>
            <h2>{t(lang, 'Naibalik ang backup', 'Backup restored')}</h2>
            <p className="kw-sub">
              {t(
                lang,
                `Handa na ang mga tala ng ${restoredShopName || bundle.preferences?.shopName || 'tindahan mo'}.`,
                `Records for ${restoredShopName || bundle.preferences?.shopName || 'your shop'} are ready.`
              )}
            </p>
          </section>

          <Button variant="primary" size="lg" fullWidth onClick={onOpenShop}>
            <Icon name="store" />
            <span>{t(lang, 'Buksan ang tindahan', 'Open shop')}</span>
          </Button>

          {bundle.hasUndoRestore && (
            <Button
              variant="secondary"
              fullWidth
              disabled={busy}
              onClick={() => void handleUndoRestore()}
            >
              <Icon name="undo" />
              <span>{t(lang, 'I-undo ang pagbabalik', 'Undo restore')}</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
