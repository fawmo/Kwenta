import { useId, useState, type FormEvent } from 'react';
import { KwentaLockup, PackArt, StorefrontArt } from '../../design/artwork';
import { Button } from '../../design/components';
import { Icon } from '../../design/icons';
import { formatPeso, parsePesoInput } from '../../domain/money';
import type { Language, PackArtId } from '../../domain/types';
import { formatUnits, PACK_LABELS, t } from '../../i18n/copy';

export interface OnboardingFlowProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  onCompleteSetup: (params: {
    shopName: string;
    product: { name: string; artId: PackArtId; priceCentavos: number; openingPacks: number };
    initialPuhunanCentavos: number;
  }) => Promise<void>;
  onTryDemo: () => Promise<void>;
  onOpenRestore: () => void;
}

type OnboardingStep = 'welcome' | 1 | 2 | 3;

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

export function OnboardingFlow({
  language,
  onChangeLanguage,
  onCompleteSetup,
  onTryDemo,
  onOpenRestore,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<OnboardingStep>('welcome');

  const [shopName, setShopName] = useState('');
  const [shopError, setShopError] = useState('');

  const [artId, setArtId] = useState<PackArtId>('banana');
  const [productName, setProductName] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [openingInput, setOpeningInput] = useState('');
  const [productErrors, setProductErrors] = useState<{
    name?: string;
    price?: string;
    opening?: string;
  }>({});

  const [puhunanInput, setPuhunanInput] = useState('');
  const [puhunanError, setPuhunanError] = useState('');

  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const shopInputId = useId();
  const productNameId = useId();
  const priceInputId = useId();
  const openingInputId = useId();
  const puhunanInputId = useId();

  const parsedPrice = parsePesoInput(priceInput, { allowZero: false });
  const parsedOpening = parseWholePacks(openingInput);
  const parsedPuhunan = parsePesoInput(puhunanInput, { allowZero: true });

  const potentialSalesCentavos =
    parsedPrice.ok && parsedOpening.ok ? parsedPrice.centavos * parsedOpening.value : null;

  const projectedProfitCentavos =
    potentialSalesCentavos !== null && parsedPuhunan.ok
      ? potentialSalesCentavos - parsedPuhunan.centavos
      : null;

  const handleTryDemo = async () => {
    if (busy) return;
    setBusy(true);
    setSubmitError('');
    try {
      await onTryDemo();
    } catch {
      setSubmitError(
        t(
          language,
          'Hindi mabuksan ang demo ngayon. Pakisubukan muli.',
          'Could not open the demo right now. Please try again.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStep1Submit = (event: FormEvent) => {
    event.preventDefault();
    if (!shopName.trim()) {
      setShopError(t(language, 'Ilagay ang pangalan ng tindahan.', 'Enter your shop name.'));
      return;
    }
    setShopError('');
    setStep(2);
  };

  const handleStep2Submit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: { name?: string; price?: string; opening?: string } = {};

    if (!productName.trim()) {
      nextErrors.name = t(language, 'Ilagay ang pangalan ng paninda.', 'Enter the product name.');
    }
    if (!parsedPrice.ok) {
      nextErrors.price = t(
        language,
        'Maglagay ng tamang presyo (higit sa ₱0).',
        'Enter a valid price above ₱0.'
      );
    }
    if (!parsedOpening.ok) {
      nextErrors.opening = t(
        language,
        'Maglagay ng buong bilang ng pack (0 pataas).',
        'Enter a whole number of packs (0 or more).'
      );
    }

    if (nextErrors.name || nextErrors.price || nextErrors.opening) {
      setProductErrors(nextErrors);
      return;
    }

    setProductErrors({});
    setSubmitError('');
    setStep(3);
  };

  const handleCompleteSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;

    if (!parsedPrice.ok || !parsedOpening.ok) {
      setStep(2);
      return;
    }

    if (!parsedPuhunan.ok) {
      setPuhunanError(
        t(
          language,
          'Maglagay ng tamang halaga ng puhunan o iwanang blangko.',
          'Enter a valid puhunan amount or leave blank.'
        )
      );
      return;
    }

    setPuhunanError('');
    setSubmitError('');
    setBusy(true);

    try {
      await onCompleteSetup({
        shopName: shopName.trim(),
        product: {
          name: productName.trim(),
          artId,
          priceCentavos: parsedPrice.centavos,
          openingPacks: parsedOpening.value,
        },
        initialPuhunanCentavos: parsedPuhunan.centavos,
      });
    } catch {
      setSubmitError(
        t(
          language,
          'Hindi nai-save ang tindahan. Nakahanda pa rin ang inilagay mo—pakisubukan muli.',
          'Could not save your shop. Your entries are still here—please try again.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  if (step === 'welcome') {
    return (
      <div className="kw-welcome">
        <div className="kw-welcome-hero">
          <KwentaLockup />
          <div
            className="kw-segmented"
            role="group"
            aria-label={t(language, 'Piliin ang wika', 'Choose language')}
          >
            <button
              type="button"
              className={language === 'fil' ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
              aria-pressed={language === 'fil'}
              onClick={() => onChangeLanguage('fil')}
            >
              {language === 'fil' && <Icon name="check" />}
              <span>Filipino</span>
            </button>
            <button
              type="button"
              className={language === 'en' ? 'kw-seg-btn kw-seg-btn--active' : 'kw-seg-btn'}
              aria-pressed={language === 'en'}
              onClick={() => onChangeLanguage('en')}
            >
              {language === 'en' && <Icon name="check" />}
              <span>English</span>
            </button>
          </div>
          <StorefrontArt />
          <h1>{t(language, 'Tara, magtinda!', "Let's open shop!")}</h1>
          <p className="kw-sub">
            {t(
              language,
              'Ilang pack ang nabenta at magkano ang kinita mo ngayon? Alamin agad kahit walang internet o account.',
              'How many packs sold and how much did you earn today? Know right away—offline and with no account.'
            )}
          </p>
        </div>

        {submitError && (
          <div className="kw-banner kw-banner--error" role="alert">
            <Icon name="info" />
            <span className="kw-banner-text">{submitError}</span>
          </div>
        )}

        <div className="kw-welcome-actions">
          <Button
            variant="mango"
            size="lg"
            fullWidth
            disabled={busy}
            onClick={() => {
              setSubmitError('');
              setStep(1);
            }}
          >
            <span>{t(language, 'Magsimula', 'Get started')}</span>
            <Icon name="arrow" />
          </Button>
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            disabled={busy}
            onClick={handleTryDemo}
          >
            <Icon name="sparkle" />
            <span>{t(language, 'Subukan ang demo', 'Try the demo')}</span>
          </Button>
          <Button
            variant="ghost"
            fullWidth
            disabled={busy}
            onClick={onOpenRestore}
          >
            <Icon name="folder" />
            <span>{t(language, 'May backup na ako', 'I already have a backup')}</span>
          </Button>
        </div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <form className="kw-onboard-step" onSubmit={handleStep1Submit} noValidate>
        <div className="kw-row kw-row--between">
          <button
            type="button"
            className="kw-icon-btn"
            onClick={() => setStep('welcome')}
            aria-label={t(language, 'Bumalik', 'Back')}
          >
            <Icon name="back" />
          </button>
          <span className="kw-sub num">{t(language, 'Hakbang 1 ng 3', 'Step 1 of 3')}</span>
        </div>

        <div className="kw-stack">
          <h1>{t(language, 'Simulan ang Kwenta', 'Start your shop')}</h1>
          <p className="kw-sub">
            {t(
              language,
              'Ano ang pangalan ng tindahan o negosyo mo? Puwede mo itong palitan anumang oras.',
              'What is the name of your shop or business? You can change it anytime.'
            )}
          </p>
        </div>

        <div className="kw-field">
          <label htmlFor={shopInputId} className="kw-label">
            {t(language, 'Pangalan ng tindahan', 'Shop name')}
          </label>
          <input
            id={shopInputId}
            type="text"
            className={shopError ? 'kw-input kw-input--error' : 'kw-input'}
            value={shopName}
            maxLength={60}
            autoComplete="organization"
            placeholder={t(language, 'Hal. Tindahan ni Aling Nena', "e.g. Nena's Snack Shop")}
            aria-invalid={Boolean(shopError)}
            onChange={(e) => {
              setShopName(e.target.value);
              if (shopError) setShopError('');
            }}
          />
          {shopError && (
            <span className="kw-field-error" role="alert">
              {shopError}
            </span>
          )}
        </div>

        <Button type="submit" variant="primary" size="lg" fullWidth>
          <span>{t(language, 'Susunod', 'Next')}</span>
          <Icon name="arrow" />
        </Button>
      </form>
    );
  }

  if (step === 2) {
    return (
      <form className="kw-onboard-step" onSubmit={handleStep2Submit} noValidate>
        <div className="kw-row kw-row--between">
          <button
            type="button"
            className="kw-icon-btn"
            onClick={() => setStep(1)}
            aria-label={t(language, 'Bumalik', 'Back')}
          >
            <Icon name="back" />
          </button>
          <span className="kw-sub num">{t(language, 'Hakbang 2 ng 3', 'Step 2 of 3')}</span>
        </div>

        <div className="kw-stack">
          <h1>{t(language, 'Unang paninda', 'First product')}</h1>
          <p className="kw-sub">
            {t(
              language,
              'Ilagay ang unang panindang binebenta mo per pack. Puwede ka pang magdagdag mamaya.',
              'Add the first item you sell by the pack. You can add more products anytime.'
            )}
          </p>
        </div>

        <div className="kw-field">
          <span className="kw-label">{t(language, 'Larawan ng pakete', 'Pack illustration')}</span>
          <div
            className="kw-art-grid"
            role="radiogroup"
            aria-label={t(language, 'Larawan ng pakete', 'Pack illustration')}
          >
            {PACK_IDS.map((id) => {
              const active = artId === id;
              const label = t(language, PACK_LABELS[id].fil, PACK_LABELS[id].en);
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
          <label htmlFor={productNameId} className="kw-label">
            {t(language, 'Pangalan ng produkto', 'Product name')}
          </label>
          <input
            id={productNameId}
            type="text"
            className={productErrors.name ? 'kw-input kw-input--error' : 'kw-input'}
            value={productName}
            maxLength={50}
            placeholder={t(language, 'Hal. Banana chips', 'e.g. Banana chips')}
            aria-invalid={Boolean(productErrors.name)}
            onChange={(e) => {
              setProductName(e.target.value);
              if (productErrors.name) {
                setProductErrors((prev) => ({ ...prev, name: undefined }));
              }
            }}
          />
          {productErrors.name && (
            <span className="kw-field-error" role="alert">
              {productErrors.name}
            </span>
          )}
        </div>

        <div className="kw-field">
          <label htmlFor={priceInputId} className="kw-label">
            {t(language, 'Presyo / pack (₱)', 'Price / pack (₱)')}
          </label>
          <input
            id={priceInputId}
            type="text"
            inputMode="decimal"
            className={productErrors.price ? 'kw-input kw-input--error num' : 'kw-input num'}
            value={priceInput}
            placeholder="25"
            aria-invalid={Boolean(productErrors.price)}
            onChange={(e) => {
              setPriceInput(e.target.value);
              if (productErrors.price) {
                setProductErrors((prev) => ({ ...prev, price: undefined }));
              }
            }}
          />
          {productErrors.price && (
            <span className="kw-field-error" role="alert">
              {productErrors.price}
            </span>
          )}
        </div>

        <div className="kw-field">
          <label htmlFor={openingInputId} className="kw-label">
            {t(language, 'Ilang pack ang meron ka?', 'How many packs do you have?')}
          </label>
          <input
            id={openingInputId}
            type="text"
            inputMode="numeric"
            className={productErrors.opening ? 'kw-input kw-input--error num' : 'kw-input num'}
            value={openingInput}
            placeholder="50"
            aria-invalid={Boolean(productErrors.opening)}
            onChange={(e) => {
              setOpeningInput(e.target.value);
              if (productErrors.opening) {
                setProductErrors((prev) => ({ ...prev, opening: undefined }));
              }
            }}
          />
          {productErrors.opening && (
            <span className="kw-field-error" role="alert">
              {productErrors.opening}
            </span>
          )}
        </div>

        {potentialSalesCentavos !== null && parsedOpening.ok && (
          <div className="kw-banner kw-banner--info" role="status" aria-live="polite">
            <Icon name="tick" />
            <span className="kw-banner-text num">
              {t(
                language,
                `${formatPeso(potentialSalesCentavos)} ang posibleng benta sa ${formatUnits(parsedOpening.value, language)}`,
                `${formatPeso(potentialSalesCentavos)} potential sales from ${formatUnits(parsedOpening.value, language)}`
              )}
            </span>
          </div>
        )}

        <Button type="submit" variant="primary" size="lg" fullWidth>
          <span>{t(language, 'Suriin', 'Review')}</span>
          <Icon name="arrow" />
        </Button>
      </form>
    );
  }

  // Step 3: Review + optional overall puhunan
  const safePriceCentavos = parsedPrice.ok ? parsedPrice.centavos : 0;
  const safeOpeningPacks = parsedOpening.ok ? parsedOpening.value : 0;

  return (
    <form className="kw-onboard-step" onSubmit={handleCompleteSubmit} noValidate>
      <div className="kw-row kw-row--between">
        <button
          type="button"
          className="kw-icon-btn"
          disabled={busy}
          onClick={() => setStep(2)}
          aria-label={t(language, 'Bumalik', 'Back')}
        >
          <Icon name="back" />
        </button>
        <span className="kw-sub num">{t(language, 'Hakbang 3 ng 3', 'Step 3 of 3')}</span>
      </div>

      <div className="kw-stack">
        <h1>{t(language, 'Suriin', 'Review')}</h1>
        <p className="kw-sub">
          {t(
            language,
            'Magsisimula ang tindahan mo nang ₱0 ang benta at gastos. Puwede mong ilagay ang kabuuang puhunan ngayon o mamaya.',
            'Your shop starts with ₱0 in sales and expenses. You can enter your overall puhunan now or log it later.'
          )}
        </p>
      </div>

      <div className="kw-card">
        <div className="kw-row kw-row--between">
          <span className="kw-sub">{t(language, 'Tindahan', 'Shop')}</span>
          <strong>{shopName.trim()}</strong>
        </div>

        <div className="kw-row">
          <span className="kw-product-row-pic">
            <PackArt artId={artId} />
          </span>
          <div className="kw-product-row-text kw-grow">
            <span className="kw-product-name">{productName.trim()}</span>
            <span className="kw-product-meta num">
              {t(
                language,
                `${formatPeso(safePriceCentavos)} / pack · ${formatUnits(safeOpeningPacks, language)} sa simula`,
                `${formatPeso(safePriceCentavos)} / pack · ${formatUnits(safeOpeningPacks, language)} opening`
              )}
            </span>
          </div>
          {potentialSalesCentavos !== null && (
            <strong className="num">{formatPeso(potentialSalesCentavos)}</strong>
          )}
        </div>
      </div>

      <div className="kw-field">
        <label htmlFor={puhunanInputId} className="kw-label">
          {t(language, 'Kabuuang puhunan ngayon (₱)', 'Total puhunan today (₱)')}
        </label>
        <input
          id={puhunanInputId}
          type="text"
          inputMode="decimal"
          className={puhunanError ? 'kw-input kw-input--error num' : 'kw-input num'}
          value={puhunanInput}
          placeholder="0"
          aria-invalid={Boolean(puhunanError)}
          onChange={(e) => {
            setPuhunanInput(e.target.value);
            if (puhunanError) setPuhunanError('');
          }}
        />
        <span className="kw-sub">
          {t(
            language,
            'Opsyonal — iwanang blangko kung ₱0 muna. Hindi kailangang magkwenta ng puhunan bawat pack.',
            'Optional — leave blank for ₱0. No need to calculate cost per pack.'
          )}
        </span>
        {puhunanError && (
          <span className="kw-field-error" role="alert">
            {puhunanError}
          </span>
        )}
      </div>

      {projectedProfitCentavos !== null && parsedPuhunan.ok && parsedPuhunan.centavos > 0 && (
        <div
          className={
            projectedProfitCentavos < 0
              ? 'kw-banner kw-banner--warn'
              : 'kw-banner kw-banner--info'
          }
          role="status"
          aria-live="polite"
        >
          <Icon name={projectedProfitCentavos < 0 ? 'info' : 'tick'} />
          <span className="kw-banner-text num">
            {projectedProfitCentavos < 0
              ? t(
                  language,
                  `Tinatayang lugi kung maubos lahat: ${formatPeso(projectedProfitCentavos)} (mas malaki ang puhunan kaysa posibleng benta)`,
                  `Estimated loss if all sells: ${formatPeso(projectedProfitCentavos)} (puhunan exceeds potential sales)`
                )
              : t(
                  language,
                  `Tinatayang kita kung maubos lahat: ${formatPeso(projectedProfitCentavos)}`,
                  `Estimated profit if all sells: ${formatPeso(projectedProfitCentavos)}`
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

      <div className="kw-welcome-actions">
        <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy}>
          <Icon name="store" />
          <span>
            {busy
              ? t(language, 'Inihahanda ang tindahan...', 'Setting up shop...')
              : t(language, 'Simulan ang pagbebenta', 'Start selling')}
          </span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          fullWidth
          disabled={busy}
          onClick={() => setStep(2)}
        >
          {t(language, 'Baguhin ang paninda', 'Edit product')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          fullWidth
          disabled={busy}
          onClick={() => setStep(1)}
        >
          {t(language, 'Baguhin ang pangalan ng tindahan', 'Edit shop name')}
        </Button>
      </div>
    </form>
  );
}
