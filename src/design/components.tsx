import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import type { Language } from '../domain/types';
import { t } from '../i18n/copy';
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
