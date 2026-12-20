import { describe, expect, it } from 'vitest';
import {
  MAX_BACKUP_BYTES,
  escapeCsvCell,
  parseAndValidateBackup,
  serializeBackup,
  serializeReportCsv
} from '../backup';
import { buildDemoSeedData, computeReportPeriod } from '../calculations';

describe('backup serialization, validation & security hardening', () => {
  it('round-trips a valid .kwenta backup file', () => {
    const dump = buildDemoSeedData('2026-12-20');
    const raw = serializeBackup(dump, '2026-12-20T10:00:00.000Z');
    const parsed = parseAndValidateBackup(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.backup.version).toBe(1);
      expect(parsed.backup.puhunanMode).toBe('overall');
      expect(parsed.backup.data.preferences.shopName).toBe('Tindahan ni Liza');
      expect(parsed.backup.data.preferences.isDemo).toBe(false);
      expect(parsed.backup.data.products).toHaveLength(3);
    }
  });

  it('rejects corrupted JSON, wrong schema, oversized files, and prototype-pollution keys', () => {
    expect(parseAndValidateBackup('{not json')).toEqual({ ok: false, errorCode: 'invalid_json' });
    expect(parseAndValidateBackup('{}')).toEqual({ ok: false, errorCode: 'invalid_schema' });
    expect(parseAndValidateBackup('{}', MAX_BACKUP_BYTES + 1)).toEqual({ ok: false, errorCode: 'too_large' });

    const malicious = '{"format":"kwenta-backup","version":1,"__proto__":{"polluted":true}}';
    expect(parseAndValidateBackup(malicious)).toEqual({ ok: false, errorCode: 'unsafe_keys' });
  });

  it('escapes CSV cells and neutralizes spreadsheet formula injection', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-cmd|calc')).toBe("'-cmd|calc");
    expect(escapeCsvCell('@HYPERLINK("http://evil")')).toBe('"\'@HYPERLINK(""http://evil"")"');
    expect(escapeCsvCell('Tindahan, "Liza"')).toBe('"Tindahan, ""Liza"""');

    const dump = buildDemoSeedData('2026-12-20');
    const report = computeReportPeriod({
      endDate: '2026-12-20',
      span: 1,
      products: dump.products,
      sales: dump.sales,
      puhunanEntries: dump.puhunanEntries,
      expenses: dump.expenses,
      stockMovements: dump.stockMovements
    });
    const csv = serializeReportCsv(report, '=Tindahan', 'fil');
    expect(csv).toContain("'=Tindahan");
    expect(csv).toContain('1250.00');
    expect(csv).toContain('740.00');
    expect(csv).toContain('450.00');
  });
});
