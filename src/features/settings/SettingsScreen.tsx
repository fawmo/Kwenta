import { useId, useState, type FormEvent } from 'react';
import { updatePreferences, type ShopStateBundle } from '../../db/repository';
import type { Language, TextSize, ThemeMode } from '../../domain/types';
import { BottomSheet, Button } from '../../design/components';
import { Icon } from '../../design/icons';
import { HELP_TOPICS, t } from '../../i18n/copy';

export interface SettingsScreenProps {
  bundle: ShopStateBundle;
  lang: Language;
  onBack: () => void;
  onOpenBackup: () => void;
  onRefresh: () => Promise<void>;
  onAnnounce: (msg: string) => void;
}

const LANGUAGE_OPTIONS: Array<{ id: Language; label: string }> = [
  { id: 'fil', label: 'Filipino' },
  { id: 'en', label: 'English' },
];

const THEME_OPTIONS: Array<{ id: ThemeMode; fil: string; en: string }> = [
  { id: 'system', fil: 'System', en: 'System' },
  { id: 'light', fil: 'Maliwanag', en: 'Light' },
  { id: 'dark', fil: 'Madilim', en: 'Dark' },
];

const TEXT_SIZE_OPTIONS: Array<{ id: TextSize; fil: string; en: string }> = [
  { id: 'standard', fil: 'Karaniwan', en: 'Standard' },
  { id: 'large', fil: 'Malaki', en: 'Large' },
];

export function SettingsScreen({
  bundle,
  lang,
  onBack,
  onOpenBackup,
  onRefresh,
  onAnnounce,
}: SettingsScreenProps) {
  const prefs = bundle.preferences;
  const shopName = prefs?.shopName ?? 'Kwenta';
  const currentTheme: ThemeMode = prefs?.theme ?? 'system';
  const currentTextSize: TextSize = prefs?.textSize ?? 'standard';

  const [renameOpen, setRenameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(shopName);
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);
  const [helpExpanded, setHelpExpanded] = useState(false);

  const shopInputId = useId();
  const shopErrorId = useId();

  const hasBackup = Boolean(
    bundle.backupMeta.lastBackupAt && bundle.backupMeta.lastBackupDataHash
  );
  const backupUpToDate =
    hasBackup && bundle.backupMeta.lastBackupDataHash === bundle.currentDataHash;

  const backupStatusText = backupUpToDate
    ? t(lang, 'May kopya ka na', 'Backup copy up to date')
    : hasBackup
      ? t(
          lang,
          'May mga pagbabago mula noong huling backup',
          'Changes since last backup'
        )
      : t(lang, 'Sa phone lang naka-save', 'Saved on this phone only');

  const handleOpenRename = () => {
    setNameDraft(shopName);
    setNameError('');
    setRenameOpen(true);
  };

  const handleSaveShopName = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError(
        t(
          lang,
          'Ilagay ang pangalan ng tindahan mo.',
          'Please enter your shop name.'
        )
      );
      return;
    }

    setSaving(true);
    setNameError('');
    try {
      await updatePreferences({ shopName: trimmed });
      await onRefresh();
      setRenameOpen(false);
      onAnnounce(
        t(
          lang,
          `Napalitan na ang pangalan ng tindahan sa ${trimmed}.`,
          `Shop name updated to ${trimmed}.`
        )
      );
    } catch {
      setNameError(
        t(
          lang,
          'Hindi nai-save ang pangalan. Pakisubukan ulit.',
          'Could not save shop name. Please try again.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangeLanguage = async (nextLang: Language) => {
    if (nextLang === lang || saving) return;
    setSaving(true);
    try {
      await updatePreferences({ language: nextLang });
      await onRefresh();
      onAnnounce(
        nextLang === 'en'
          ? 'Language changed to English.'
          : 'Pinalitan ang wika sa Filipino.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangeTheme = async (nextTheme: ThemeMode) => {
    if (nextTheme === currentTheme || saving) return;
    setSaving(true);
    try {
      await updatePreferences({ theme: nextTheme });
      await onRefresh();
      const label = THEME_OPTIONS.find((opt) => opt.id === nextTheme);
      onAnnounce(
        t(
          lang,
          `Napalitan ang hitsura sa ${label?.fil ?? nextTheme}.`,
          `Appearance changed to ${label?.en ?? nextTheme}.`
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangeTextSize = async (nextSize: TextSize) => {
    if (nextSize === currentTextSize || saving) return;
    setSaving(true);
    try {
      await updatePreferences({ textSize: nextSize });
      await onRefresh();
      onAnnounce(
        nextSize === 'large'
          ? t(lang, 'Pinalaki ang teksto.', 'Text size set to Large.')
          : t(lang, 'Ibinalik sa karaniwang laki ng teksto.', 'Text size set to Standard.')
      );
    } finally {
      setSaving(false);
    }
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
          <h1>{t(lang, 'Settings', 'Settings')}</h1>
        </div>
      </div>

      {/* Shop name deep green hero card */}
      <section className="kw-hero" aria-label={t(lang, 'Tindahan', 'Shop')}>
        <div className="kw-hero-lead">
          <div className="kw-row kw-row--between">
            <div className="kw-row kw-grow">
              <Icon name="store" />
              <div className="kw-grow">
                <div className="kw-hero-eyebrow">
                  {t(lang, 'Pangalan ng tindahan', 'Shop name')}
                </div>
                <h2 className="kw-header-title">{shopName}</h2>
              </div>
            </div>
            <Button
              variant="mango"
              size="sm"
              onClick={handleOpenRename}
              disabled={!prefs}
            >
              <Icon name="edit" />
              <span>{t(lang, 'Baguhin', 'Edit')}</span>
            </Button>
          </div>
        </div>
      </section>

      {/* Preferences card: Wika, Hitsura, Laki ng teksto */}
      <section className="kw-card" aria-label={t(lang, 'Mga kagustuhan', 'Preferences')}>
        <div className="kw-field">
          <span className="kw-label">{t(lang, 'Wika', 'Language')}</span>
          <div
            className="kw-segmented"
            role="group"
            aria-label={t(lang, 'Pumili ng wika', 'Choose language')}
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = lang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={active ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
                  aria-pressed={active}
                  disabled={saving}
                  onClick={() => void handleChangeLanguage(opt.id)}
                >
                  {active && <Icon name="check" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="kw-field">
          <span className="kw-label">{t(lang, 'Hitsura', 'Appearance')}</span>
          <div
            className="kw-segmented"
            role="group"
            aria-label={t(lang, 'Pumili ng hitsura', 'Choose appearance')}
          >
            {THEME_OPTIONS.map((opt) => {
              const active = currentTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={active ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
                  aria-pressed={active}
                  disabled={saving}
                  onClick={() => void handleChangeTheme(opt.id)}
                >
                  {active && <Icon name="check" />}
                  <span>{t(lang, opt.fil, opt.en)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="kw-field">
          <span className="kw-label">{t(lang, 'Laki ng teksto', 'Text size')}</span>
          <div
            className="kw-segmented"
            role="group"
            aria-label={t(lang, 'Pumili ng laki ng teksto', 'Choose text size')}
          >
            {TEXT_SIZE_OPTIONS.map((opt) => {
              const active = currentTextSize === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={active ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
                  aria-pressed={active}
                  disabled={saving}
                  onClick={() => void handleChangeTextSize(opt.id)}
                >
                  {active && <Icon name="check" />}
                  <span>{t(lang, opt.fil, opt.en)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Navigation rows: Backup at pagbabalik & Tulong */}
      <section className="kw-card" aria-label={t(lang, 'Backup at tulong', 'Backup and help')}>
        <button
          type="button"
          className="kw-product-row-info"
          onClick={onOpenBackup}
        >
          <span className="kw-record-icon">
            <Icon name="folder" />
          </span>
          <span className="kw-product-row-text kw-grow">
            <span className="kw-product-name">
              {t(lang, 'Backup at pagbabalik', 'Backup & restore')}
            </span>
            <span className="kw-sub">{backupStatusText}</span>
          </span>
          <Icon name="next" />
        </button>

        <div className="kw-faq-item">
          <button
            type="button"
            className="kw-product-row-info"
            aria-expanded={helpExpanded}
            onClick={() => setHelpExpanded((prev) => !prev)}
          >
            <span className="kw-record-icon">
              <Icon name="help" />
            </span>
            <span className="kw-product-row-text kw-grow">
              <span className="kw-product-name">{t(lang, 'Tulong', 'Help')}</span>
              <span className="kw-sub">
                {t(
                  lang,
                  'Maikling gabay sa paggamit ng Kwenta',
                  'Short guides on using Kwenta'
                )}
              </span>
            </span>
            <Icon name={helpExpanded ? 'minus' : 'next'} />
          </button>

          {helpExpanded && (
            <div className="kw-stack">
              {HELP_TOPICS.map((topic) => (
                <details key={topic.id} className="kw-faq-item">
                  <summary className="kw-faq-summary">
                    <span>{t(lang, topic.question.fil, topic.question.en)}</span>
                    <Icon name="next" />
                  </summary>
                  <p className="kw-faq-body">
                    {t(lang, topic.answer.fil, topic.answer.en)}
                  </p>
                </details>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Rename shop BottomSheet */}
      <BottomSheet
        open={renameOpen}
        onClose={() => {
          if (!saving) setRenameOpen(false);
        }}
        title={t(lang, 'Palitan ang pangalan', 'Rename shop')}
        closeLabel={t(lang, 'Isara', 'Close')}
      >
        <form className="kw-stack" onSubmit={(e) => void handleSaveShopName(e)} noValidate>
          <div className="kw-field">
            <label htmlFor={shopInputId} className="kw-label">
              {t(lang, 'Pangalan ng tindahan', 'Shop name')}
            </label>
            <input
              id={shopInputId}
              type="text"
              className={nameError ? 'kw-input kw-input--error' : 'kw-input'}
              value={nameDraft}
              maxLength={120}
              autoComplete="organization"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? shopErrorId : undefined}
              onChange={(e) => {
                setNameDraft(e.target.value);
                if (nameError) setNameError('');
              }}
            />
            {nameError && (
              <p id={shopErrorId} className="kw-field-error" role="alert">
                {nameError}
              </p>
            )}
          </div>

          <div className="kw-row">
            <Button
              variant="secondary"
              fullWidth
              disabled={saving}
              onClick={() => setRenameOpen(false)}
            >
              {t(lang, 'Kanselahin', 'Cancel')}
            </Button>
            <Button type="submit" variant="primary" fullWidth disabled={saving}>
              {t(lang, 'I-save', 'Save')}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
