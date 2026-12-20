import type { ExpenseCategory, Language, PackArtId } from '../domain/types';
import type { IconName } from '../design/icons';

const intFormatter = new Intl.NumberFormat('en-PH', {
  maximumFractionDigits: 0,
});

export function t(lang: Language, fil: string, en: string): string {
  return lang === 'en' ? en : fil;
}

export function formatUnits(qty: number, lang: Language): string {
  const safe = Number.isFinite(qty) ? Math.trunc(qty) : 0;
  const unit = Math.abs(safe) === 1 ? 'pack' : 'packs';
  return lang === 'en'
    ? `${intFormatter.format(safe)} ${unit}`
    : `${intFormatter.format(safe)} ${unit}`;
}

export const PACK_LABELS: Record<PackArtId, { fil: string; en: string }> = {
  banana: { fil: 'Saging', en: 'Banana' },
  crisps: { fil: 'Tsitsirya', en: 'Chips' },
  sweets: { fil: 'Matamis', en: 'Sweets' },
  pack: { fil: 'Berdeng pakete', en: 'Green pack' },
};

export const EXPENSE_CATEGORIES: Array<{
  id: ExpenseCategory;
  fil: string;
  en: string;
  icon: IconName;
}> = [
  { id: 'transport', fil: 'Pamasahe', en: 'Transport', icon: 'bus' },
  { id: 'packaging', fil: 'Balot', en: 'Packaging', icon: 'parcel' },
  { id: 'food', fil: 'Pagkain', en: 'Meals', icon: 'cup' },
  { id: 'other', fil: 'Iba pa', en: 'Other', icon: 'dots' },
];

export interface HelpTopic {
  id: string;
  question: { fil: string; en: string };
  answer: { fil: string; en: string };
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'quick-and-bulk-sales',
    question: {
      fil: 'Paano magtala ng benta habang nagtitinda?',
      en: 'How do I record sales while selling?',
    },
    answer: {
      fil: 'Pindutin ang +1 sa paninda para sa isang pack. Pindutin ang mismong paninda kapag maramihan ang binili. Kung nagkamali, pindutin ang Ibalik (Undo) o ayusin ito sa Talaan.',
      en: 'Tap +1 on a product to log one pack. Tap the product itself to enter a larger quantity. If you make a mistake, tap Undo or fix it in Records.',
    },
  },
  {
    id: 'closing-count',
    question: {
      fil: 'Paano gumagana ang bilang sa pagsara?',
      en: 'How does the closing count work?',
    },
    answer: {
      fil: 'Sa dulo ng araw, ilagay kung ilang pack ang natira sa bawat paninda. Puwede ring magdagdag ng restock o nasirang pack. Ang nawawalang stock ay ituturing na nabenta sa regular na presyo, at ang natirang bilang ang magiging simula kinabukasan. Puwede mo itong buksan muli kung may babaguhin.',
      en: 'At closing, enter how many packs are left for each product. You can also record extra stock or spoiled packs. Unaccounted packs are treated as sold at the regular price, and your remaining count carries over to tomorrow. You can reopen a closed day anytime to correct it.',
    },
  },
  {
    id: 'overall-puhunan-profit',
    question: {
      fil: 'Paano kinukwenta ang Kita at Puhunan?',
      en: 'How are profit and capital (puhunan) calculated?',
    },
    answer: {
      fil: 'Ginagamit ng Kwenta ang kabuuang puhunan: Kita = Benta − Puhunan − Iba pang gastos. Itala lang ang kabuuang puhunan na inilabas mo (hal. pinamili o pinagawa ng paninda) at ang iba pang gastos tulad ng pamasahe o balot. Hindi mo kailangang maglagay ng puhunan bawat pack. Kapag mas malaki ang gastos kaysa benta, ipapakita itong Lugi.',
      en: 'Kwenta uses overall capital (puhunan): Profit = Sales − Puhunan − Other expenses. Simply record your total puhunan spent for stock alongside other expenses like transport or packaging—no per-pack costing needed. If expenses exceed sales, Kwenta clearly shows it as a Loss.',
    },
  },
  {
    id: 'local-storage-backup',
    question: {
      fil: 'Saan naka-save ang tala ko at paano mag-backup?',
      en: 'Where are my records saved and how do backups work?',
    },
    answer: {
      fil: 'Lahat ng tala ay naka-save mismo sa telepono mo at gumagana kahit walang internet. Dahil lokal lang ito, maaaring mabura ang datos kapag nag-clear ng browser data o nawala ang telepono. Gumawa ng .kwenta backup file sa Settings at itago sa ibang lugar (tulad ng Google Drive o isa pang device). Ang CSV export ay para lang sa spreadsheet.',
      en: 'All records are saved directly on this device and work offline. Because storage is local-only, clearing browser data or losing your phone can erase your records. Create a .kwenta backup file in Settings and store a copy elsewhere (such as cloud storage or another device). CSV exports are for spreadsheets only.',
    },
  },
];
