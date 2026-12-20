import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  exitDemoShop,
  initializeShop,
  loadAppState,
  loadDemoShop,
  startNextBusinessDay,
  updatePreferences,
  type ShopStateBundle
} from './db/repository';
import { computeDaySnapshot } from './domain/calculations';
import { formatDateWithWeekday, getManilaDateKey } from './domain/calendar';
import type { Language, PackArtId } from './domain/types';
import { KwentaLockup, TallyMark } from './design/artwork';
import { AppShell, BottomSheet, Button, TabBar, type TabId } from './design/components';
import { Icon } from './design/icons';
import { t } from './i18n/copy';
import { OnboardingFlow } from './features/onboarding/OnboardingFlow';
import { TodayScreen } from './features/today/TodayScreen';
import { ProductsScreen } from './features/products/ProductsScreen';
import { RecordsScreen } from './features/records/RecordsScreen';
import { ClosingFlow } from './features/closing/ClosingFlow';
import { ReportsScreen } from './features/reports/ReportsScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { BackupScreen } from './features/backup/BackupScreen';
import { initPwa } from './pwa';

type OverlayView =
  | null
  | { kind: 'closing' }
  | { kind: 'reports'; returnTo: 'records' | 'closing' | 'backup' }
  | { kind: 'settings' }
  | { kind: 'backup'; returnTo: 'settings' | 'welcome'; isWelcomeRestore?: boolean };

export function App() {
  const [bundle, setBundle] = useState<ShopStateBundle | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [welcomeLang, setWelcomeLang] = useState<Language>('fil');
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [overlay, setOverlay] = useState<OverlayView>(null);
  const [offlineSheetOpen, setOfflineSheetOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineReady, setOfflineReady] = useState(false);
  const [offlineReadyDismissed, setOfflineReadyDismissed] = useState(false);
  const [pendingUpdate, setPendingUpdate] = useState<(() => Promise<void>) | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const realTodayKey = getManilaDateKey();

  const refresh = useCallback(async () => {
    try {
      const next = await loadAppState();
      setBundle(next);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // Request persistent storage best-effort so browser is less likely to evict IndexedDB
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    initPwa({
      onOfflineReady: () => setOfflineReady(true),
      onNeedRefresh: (update) => setPendingUpdate(() => update)
    });
  }, [refresh]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const prefs = bundle?.preferences ?? null;
  const lang: Language = prefs?.onboarded ? prefs.language : welcomeLang;
  const theme = prefs?.theme ?? 'light';
  const textSize = prefs?.textSize ?? 'standard';

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang === 'fil' ? 'tl' : 'en';
    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
    if (textSize === 'large') {
      root.setAttribute('data-text', 'large');
    } else {
      root.removeAttribute('data-text');
    }
  }, [lang, theme, textSize]);

  const activeBusinessDate = prefs?.activeBusinessDate ?? realTodayKey;

  const activeProducts = useMemo(
    () => (bundle?.products ?? []).filter((p) => p.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [bundle]
  );

  const snapshot = useMemo(() => {
    if (!bundle) return null;
    const dayRecord = bundle.businessDays.find((d) => d.businessDate === activeBusinessDate);
    const closingRecord = bundle.dailyClosings.find((c) => c.businessDate === activeBusinessDate);
    return computeDaySnapshot({
      businessDate: activeBusinessDate,
      isClosed: dayRecord?.status === 'closed',
      products: activeProducts,
      stockMovements: bundle.stockMovements,
      sales: bundle.sales,
      puhunanEntries: bundle.puhunanEntries,
      expenses: bundle.expenses,
      dailyClosing: closingRecord
    });
  }, [bundle, activeBusinessDate, activeProducts]);

  const announce = useCallback((msg: string) => {
    setAnnouncement('');
    window.setTimeout(() => setAnnouncement(msg), 20);
  }, []);

  const handleCompleteSetup = useCallback(
    async (params: {
      shopName: string;
      product: {
        name: string;
        artId: PackArtId;
        imageDataUrl?: string;
        priceCentavos: number;
        openingPacks: number;
      };
      initialPuhunanCentavos: number;
    }) => {
      await initializeShop({
        shopName: params.shopName,
        language: welcomeLang,
        product: params.product,
        initialPuhunanCentavos: params.initialPuhunanCentavos,
        businessDate: realTodayKey
      });
      setActiveTab('today');
      setOverlay(null);
      await refresh();
      announce(t(welcomeLang, 'Handa na ang tindahan mo.', 'Your shop is ready.'));
    },
    [welcomeLang, realTodayKey, refresh, announce]
  );

  const handleTryDemo = useCallback(async () => {
    await loadDemoShop(welcomeLang, realTodayKey);
    setActiveTab('today');
    setOverlay(null);
    await refresh();
    announce(t(welcomeLang, 'Binuksan ang demo na tindahan.', 'Opened demo shop.'));
  }, [welcomeLang, realTodayKey, refresh, announce]);

  const handleExitDemo = useCallback(async () => {
    const currentLang = lang;
    await exitDemoShop();
    setWelcomeLang(currentLang);
    setOverlay(null);
    setActiveTab('today');
    await refresh();
  }, [lang, refresh]);

  const handleCarryOverToToday = useCallback(async () => {
    await startNextBusinessDay({ fromDate: activeBusinessDate, toDate: realTodayKey });
    await refresh();
    announce(t(lang, 'Nailipat na ang stock sa ngayon.', 'Stock carried over to today.'));
  }, [activeBusinessDate, realTodayKey, refresh, announce, lang]);

  const handleWelcomeLanguageChange = useCallback(
    async (nextLang: Language) => {
      setWelcomeLang(nextLang);
      if (prefs) {
        await updatePreferences({ language: nextLang });
        await refresh();
      }
    },
    [prefs, refresh]
  );

  if (loadError) {
    return (
      <AppShell>
        <div className="kw-empty">
          <Icon name="info" />
          <h1>{t(lang, 'Hindi mabuksan ang mga tala', 'Unable to open local records')}</h1>
          <p>
            {t(
              lang,
              'Suriin ang storage ng browser at subukan muli.',
              'Please check your browser storage settings and try again.'
            )}
          </p>
          <Button variant="primary" onClick={() => void refresh()}>
            {t(lang, 'Subukan muli', 'Try again')}
          </Button>
        </div>
      </AppShell>
    );
  }

  if (!bundle || !snapshot) {
    return (
      <AppShell>
        <div className="kw-empty">
          <KwentaLockup />
          <p>{t(lang, 'Binubuksan ang Kwenta…', 'Loading Kwenta…')}</p>
        </div>
      </AppShell>
    );
  }

  // Welcome-triggered backup restore flow
  if (!prefs?.onboarded && overlay?.kind === 'backup') {
    return (
      <>
        <AppShell>
          <BackupScreen
            bundle={bundle}
            lang={lang}
            isWelcomeRestore={overlay.isWelcomeRestore}
            onBack={() => setOverlay(null)}
            onOpenShop={() => {
              setOverlay(null);
              setActiveTab('today');
            }}
            onOpenReports={() => setOverlay({ kind: 'reports', returnTo: 'backup' })}
            onRefresh={refresh}
            onAnnounce={announce}
          />
        </AppShell>
        <div className="kw-sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
      </>
    );
  }

  // Onboarding / Welcome
  if (!prefs?.onboarded) {
    return (
      <>
        <AppShell>
          <OnboardingFlow
            language={welcomeLang}
            onChangeLanguage={(l) => void handleWelcomeLanguageChange(l)}
            onCompleteSetup={handleCompleteSetup}
            onTryDemo={handleTryDemo}
            onOpenRestore={() =>
              setOverlay({ kind: 'backup', returnTo: 'welcome', isWelcomeRestore: true })
            }
          />
        </AppShell>
        <div className="kw-sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
      </>
    );
  }

  const topPwaBanner = pendingUpdate ? (
    <div className="kw-banner kw-banner--info" role="status">
      <Icon name="sparkle" />
      <span>{t(lang, 'May bagong bersyon ng Kwenta.', 'A new version of Kwenta is ready.')}</span>
      <Button size="sm" variant="primary" onClick={() => void pendingUpdate()}>
        {t(lang, 'I-update', 'Update')}
      </Button>
    </div>
  ) : offlineReady && !offlineReadyDismissed ? (
    <div className="kw-banner kw-banner--info" role="status">
      <Icon name="tick" />
      <span>
        {t(lang, 'Handa nang gamitin kahit walang internet.', 'Ready to use even without internet.')}
      </span>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setOfflineReadyDismissed(true)}
        aria-label={t(lang, 'Isara', 'Dismiss')}
      >
        <Icon name="close" />
      </Button>
    </div>
  ) : null;

  // Overlay routes (Closing, Reports, Settings, Backup) hide bottom tab bar
  if (overlay) {
    return (
      <>
        <AppShell banner={topPwaBanner}>
          {overlay.kind === 'closing' && (
            <ClosingFlow
              bundle={bundle}
              snapshot={snapshot}
              lang={lang}
              realTodayKey={realTodayKey}
              onRefresh={refresh}
              onAnnounce={announce}
              onBackToToday={() => {
                setOverlay(null);
                setActiveTab('today');
              }}
              onOpenReports={() => setOverlay({ kind: 'reports', returnTo: 'closing' })}
            />
          )}
          {overlay.kind === 'reports' && (
            <ReportsScreen
              bundle={bundle}
              lang={lang}
              todayKey={realTodayKey}
              onBack={() => {
                if (overlay.returnTo === 'closing') {
                  setOverlay({ kind: 'closing' });
                } else if (overlay.returnTo === 'backup') {
                  setOverlay({ kind: 'backup', returnTo: 'settings' });
                } else {
                  setOverlay(null);
                  setActiveTab('records');
                }
              }}
              onAnnounce={announce}
            />
          )}
          {overlay.kind === 'settings' && (
            <SettingsScreen
              bundle={bundle}
              lang={lang}
              onBack={() => setOverlay(null)}
              onOpenBackup={() => setOverlay({ kind: 'backup', returnTo: 'settings' })}
              onRefresh={refresh}
              onAnnounce={announce}
            />
          )}
          {overlay.kind === 'backup' && (
            <BackupScreen
              bundle={bundle}
              lang={lang}
              onBack={() =>
                setOverlay(overlay.returnTo === 'settings' ? { kind: 'settings' } : null)
              }
              onOpenShop={() => {
                setOverlay(null);
                setActiveTab('today');
              }}
              onOpenReports={() => setOverlay({ kind: 'reports', returnTo: 'backup' })}
              onRefresh={refresh}
              onAnnounce={announce}
            />
          )}
        </AppShell>
        <div className="kw-sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
      </>
    );
  }

  // Main 3-tab shell (AppShell renders the outer <header className="kw-header">)
  const statusText = isOnline
    ? offlineReady
      ? t(lang, 'Handa offline', 'Offline ready')
      : 'Online'
    : 'Offline';
  const headerDate = formatDateWithWeekday(activeBusinessDate, lang);

  const header = (
    <>
      <div className="kw-header-shop">
        <TallyMark className="kw-header-mark" />
        <div className="kw-header-shop-meta">
          <span className="kw-header-shop-name">{prefs.shopName}</span>
          <button
            type="button"
            className="kw-header-status-btn"
            onClick={() => setOfflineSheetOpen(true)}
            aria-label={t(lang, 'Paano gumagana kapag offline?', 'How does offline mode work?')}
          >
            <span
              className={
                isOnline ? 'kw-status-dot' : 'kw-status-dot kw-status-dot--offline'
              }
              aria-hidden="true"
            />
            <span className="kw-header-status-text">
              {statusText} · {headerDate}
            </span>
          </button>
        </div>
      </div>
      <div className="kw-header-actions">
        <button
          type="button"
          className="kw-icon-btn"
          onClick={() => setOverlay({ kind: 'settings' })}
          aria-label={t(lang, 'Mga setting', 'Settings')}
        >
          <Icon name="gear" />
        </button>
      </div>
    </>
  );

  return (
    <>
      <AppShell
        header={header}
        banner={topPwaBanner}
        bottomNav={<TabBar activeTab={activeTab} onSelect={setActiveTab} lang={lang} />}
      >
        {activeTab === 'today' && (
          <TodayScreen
            bundle={bundle}
            snapshot={snapshot}
            lang={lang}
            realTodayKey={realTodayKey}
            onRefresh={refresh}
            onAnnounce={announce}
            onOpenClosing={() => setOverlay({ kind: 'closing' })}
            onExitDemo={handleExitDemo}
            onCarryOverToToday={handleCarryOverToToday}
          />
        )}
        {activeTab === 'products' && (
          <ProductsScreen
            bundle={bundle}
            snapshot={snapshot}
            lang={lang}
            onRefresh={refresh}
            onAnnounce={announce}
            onOpenClosing={() => setOverlay({ kind: 'closing' })}
          />
        )}
        {activeTab === 'records' && (
          <RecordsScreen
            bundle={bundle}
            snapshot={snapshot}
            lang={lang}
            onRefresh={refresh}
            onAnnounce={announce}
            onOpenReports={() => setOverlay({ kind: 'reports', returnTo: 'records' })}
            onGoToToday={() => setActiveTab('today')}
          />
        )}
      </AppShell>

      <BottomSheet
        open={offlineSheetOpen}
        onClose={() => setOfflineSheetOpen(false)}
        title={t(lang, 'Kahit walang internet', 'Works without internet')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <div className="kw-stack">
          <p>
            {t(
              lang,
              'Naka-save mismo sa phone mo ang lahat ng benta, puhunan, gastos, at stock. Gumagana ang Kwenta kahit mahina o walang signal.',
              'All your sales, puhunan, expenses, and stock are saved directly on this phone. Kwenta keeps working even without an internet connection.'
            )}
          </p>
          <p className="kw-sub">
            {offlineReady
              ? t(
                  lang,
                  'Naka-cache na ang app para mabuksan kahit offline.',
                  'The app is cached and ready to reopen offline.'
                )
              : t(
                  lang,
                  'Kapag binura ang data ng browser o nawala ang phone, puwedeng mawala ang mga tala. Gumawa ng .kwenta backup sa Mga setting.',
                  'Clearing browser data or losing your phone can erase local records. Create a .kwenta backup in Settings.'
                )}
          </p>
          <Button variant="primary" fullWidth onClick={() => setOfflineSheetOpen(false)}>
            {t(lang, 'Sige', 'Got it')}
          </Button>
        </div>
      </BottomSheet>

      <div className="kw-sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
    </>
  );
}

export default App;
