import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { processProductImageFile } from '../domain/imageUpload';
import type { Language, PackArtId } from '../domain/types';
import { PACK_LABELS, t } from '../i18n/copy';
import { PackArt } from './artwork';
import { Icon, type IconName } from './icons';

export type ButtonVariant = 'primary' | 'mango' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    'kw-btn',
    `kw-btn--${variant}`,
    `kw-btn--${size}`,
    fullWidth ? 'kw-btn--full' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel?: string;
  children: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  closeLabel = 'Close',
  children,
}: BottomSheetProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    sheetRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="kw-sheet-layer" role="presentation">
      <div
        className="kw-sheet-backdrop"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={sheetRef}
        className="kw-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="kw-sheet-header">
          <h2 id={titleId} className="kw-sheet-title">
            {title}
          </h2>
          <button
            type="button"
            className="kw-sheet-dismiss"
            onClick={onClose}
            aria-label={closeLabel}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="kw-sheet-body">{children}</div>
      </div>
    </div>
  );
}

export interface StepperProps {
  id: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  label: string;
  large?: boolean;
  disabled?: boolean;
}

export function Stepper({
  id,
  value,
  min = 0,
  max = 9999,
  onChange,
  label,
  large = false,
  disabled = false,
}: StepperProps) {
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.trunc(n)));

  const handleDecrement = () => {
    if (disabled || value <= min) return;
    onChange(clamp(value - 1));
  };

  const handleIncrement = () => {
    if (disabled || value >= max) return;
    onChange(clamp(value + 1));
  };

  const handleInputChange = (raw: string) => {
    if (raw === '') {
      onChange(min);
      return;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChange(clamp(parsed));
    }
  };

  return (
    <div
      className={large ? 'kw-stepper kw-stepper--large' : 'kw-stepper'}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        className="kw-stepper-btn"
        onClick={handleDecrement}
        disabled={disabled || value <= min}
        aria-label={`${label} −1`}
      >
        <Icon name="minus" />
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        className="kw-stepper-input num"
        value={value}
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => handleInputChange(e.target.value)}
      />
      <button
        type="button"
        className="kw-stepper-btn"
        onClick={handleIncrement}
        disabled={disabled || value >= max}
        aria-label={`${label} +1`}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}

export interface ScallopedReceiptProps {
  children: ReactNode;
  className?: string;
}

export function ScallopedReceipt({ children, className }: ScallopedReceiptProps) {
  return (
    <div className={className ? `kw-receipt ${className}` : 'kw-receipt'}>
      {children}
    </div>
  );
}

export interface UndoBannerProps {
  message: string;
  undoLabel: string;
  onUndo: () => void;
  onDismiss?: () => void;
}

export function UndoBanner({
  message,
  undoLabel,
  onUndo,
  onDismiss,
}: UndoBannerProps) {
  return (
    <div className="kw-banner kw-banner--undo" role="status" aria-live="polite">
      <span className="kw-banner-text">{message}</span>
      <div className="kw-banner-actions">
        <button type="button" className="kw-undo-btn" onClick={onUndo}>
          <Icon name="undo" />
          <span>{undoLabel}</span>
        </button>
        {onDismiss && (
          <button
            type="button"
            className="kw-banner-dismiss"
            onClick={onDismiss}
            aria-label="Dismiss"
          >
            <Icon name="close" />
          </button>
        )}
      </div>
    </div>
  );
}

export interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
  className?: string;
}

export function ProgressBar({ value, max, label, className }: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const safeVal = Math.max(0, Math.min(safeMax, value));

  return (
    <progress
      className={className ? `kw-progress ${className}` : 'kw-progress'}
      value={safeVal}
      max={safeMax}
      aria-label={label}
    />
  );
}

export interface AppShellProps {
  header?: ReactNode;
  banner?: ReactNode;
  bottomNav?: ReactNode;
  children: ReactNode;
}

export function AppShell({ header, banner, bottomNav, children }: AppShellProps) {
  return (
    <div className="kw-viewport">
      <div className="kw-shell">
        {header && <header className="kw-header">{header}</header>}
        {banner && <div className="kw-shell-banner">{banner}</div>}
        <main className="kw-main">{children}</main>
        {bottomNav && <div className="kw-shell-footer">{bottomNav}</div>}
      </div>
    </div>
  );
}

export type TabId = 'today' | 'products' | 'records';

export interface TabBarProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  lang: Language;
}

const TABS: Array<{ id: TabId; icon: IconName; fil: string; en: string }> = [
  { id: 'today', icon: 'home', fil: 'Ngayon', en: 'Today' },
  { id: 'products', icon: 'box', fil: 'Paninda', en: 'Products' },
  { id: 'records', icon: 'book', fil: 'Talaan', en: 'Records' },
];

export function TabBar({ activeTab, onSelect, lang }: TabBarProps) {
  return (
    <nav className="kw-tabbar" aria-label={t(lang, 'Nabigasyon', 'Navigation')}>
      {TABS.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            className={active ? 'kw-tab kw-tab--active' : 'kw-tab'}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(tab.id)}
          >
            <Icon name={tab.icon} className="kw-tab-icon" />
            <span className="kw-tab-label">{t(lang, tab.fil, tab.en)}</span>
          </button>
        );
      })}
    </nav>
  );
}

export interface ProductPhotoPickerProps {
  lang: Language;
  artId: PackArtId;
  imageDataUrl?: string;
  onSelectArt: (artId: PackArtId) => void;
  onChangeImage: (dataUrl: string | undefined) => void;
  disabled?: boolean;
}

const PRESET_PACK_ARTS: PackArtId[] = ['banana', 'crisps', 'sweets', 'pack'];

export function ProductPhotoPicker({
  lang,
  artId,
  imageDataUrl,
  onSelectArt,
  onChangeImage,
  disabled = false,
}: ProductPhotoPickerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setProcessing(true);
    try {
      const result = await processProductImageFile(file);
      if (result.ok) {
        onChangeImage(result.dataUrl);
      } else if (result.errorCode === 'too_large') {
        setError(
          t(
            lang,
            'Masyadong malaki ang larawan. Pumili ng hanggang 5 MB lang.',
            'Photo is too large. Choose an image up to 5 MB.',
          ),
        );
      } else if (result.errorCode === 'invalid_type') {
        setError(
          t(
            lang,
            'Hindi suportado ang file na ito. Gumamit ng JPG, PNG, o WebP.',
            'Unsupported file type. Please use JPG, PNG, or WebP.',
          ),
        );
      } else {
        setError(
          t(
            lang,
            'Hindi mabasa ang larawan. Subukan ang ibang file.',
            'Could not read that image. Please try another file.',
          ),
        );
      }
    } finally {
      setProcessing(false);
    }
  };

  const isBusy = disabled || processing;

  return (
    <div className="kw-photo-picker">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleFileChange}
        disabled={isBusy}
      />

      <div className="kw-photo-picker-top">
        <div className="kw-photo-preview">
          <PackArt artId={artId} imageDataUrl={imageDataUrl} />
        </div>
        <div className="kw-photo-actions">
          <div className="kw-photo-btns">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileRef.current?.click()}
              disabled={isBusy}
            >
              <Icon name="camera" />
              <span>
                {t(
                  lang,
                  imageDataUrl ? 'Palitan ang larawan' : 'Mag-upload ng larawan',
                  imageDataUrl ? 'Change photo' : 'Upload photo',
                )}
              </span>
            </Button>
            {imageDataUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setError(null);
                  onChangeImage(undefined);
                }}
                disabled={isBusy}
              >
                <Icon name="trash" />
                <span>{t(lang, 'Alisin', 'Remove')}</span>
              </Button>
            )}
          </div>
          <span className="kw-sub">
            {t(lang, 'JPG, PNG, o WebP · hanggang 5 MB', 'JPG, PNG, or WebP · up to 5 MB')}
          </span>
        </div>
      </div>

      {error && (
        <div className="kw-field-error" role="alert">
          {error}
        </div>
      )}

      <span className="kw-sub">
        {t(lang, 'O pumili ng nakahandang larawan', 'Or pick a built-in picture')}
      </span>

      <div className="kw-thumbs">
        {PRESET_PACK_ARTS.map((id) => {
          const selected = !imageDataUrl && artId === id;
          return (
            <button
              key={id}
              type="button"
              className={selected ? 'kw-art-option kw-art-option--active' : 'kw-art-option'}
              aria-pressed={selected}
              disabled={isBusy}
              onClick={() => {
                setError(null);
                onSelectArt(id);
                onChangeImage(undefined);
              }}
            >
              <PackArt artId={id} className="kw-art-option-pic" />
              <span>{t(lang, PACK_LABELS[id].fil, PACK_LABELS[id].en)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
