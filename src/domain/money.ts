const MAX_PESOS = 999_999.99;

export function pesosToCentavos(pesos: number): number {
  if (!Number.isFinite(pesos)) {
    throw new Error('Invalid peso amount');
  }
  return Math.round(pesos * 100);
}

export function centavosToPesosInput(centavos: number): string {
  if (!Number.isInteger(centavos)) return '';
  if (centavos % 100 === 0) return String(centavos / 100);
  return (centavos / 100).toFixed(2);
}

export function parsePesoInput(
  raw: string,
  options: { allowZero?: boolean; maxPesos?: number } = {}
): { ok: true; centavos: number } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return options.allowZero ? { ok: true, centavos: 0 } : { ok: false };
  }
  // Allow only plain non-negative decimal strings with up to 2 decimal places
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { ok: false };
  }
  const value = Number(trimmed);
  const max = options.maxPesos ?? MAX_PESOS;
  if (!Number.isFinite(value) || value < 0 || value > max) {
    return { ok: false };
  }
  const centavos = Math.round(value * 100);
  if (!options.allowZero && centavos <= 0) {
    return { ok: false };
  }
  return { ok: true, centavos };
}

export function formatPeso(centavos: number, options: { signed?: boolean } = {}): string {
  const safe = Number.isFinite(centavos) ? Math.round(centavos) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const wholeFormatted = whole.toLocaleString('en-PH');
  const amount = frac === 0 ? `₱${wholeFormatted}` : `₱${wholeFormatted}.${String(frac).padStart(2, '0')}`;
  if (negative) return `−${amount}`;
  if (options.signed && safe > 0) return `+${amount}`;
  return amount;
}
