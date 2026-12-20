export type IconName =
  | 'gear'
  | 'chart'
  | 'file'
  | 'download'
  | 'folder'
  | 'help'
  | 'store'
  | 'prev'
  | 'next'
  | 'screen'
  | 'bus'
  | 'cup'
  | 'dots'
  | 'grid'
  | 'list'
  | 'calendar'
  | 'parcel'
  | 'arrow'
  | 'close'
  | 'edit'
  | 'phone'
  | 'receipt'
  | 'sparkle'
  | 'home'
  | 'globe'
  | 'offline'
  | 'box'
  | 'book'
  | 'calc'
  | 'plus'
  | 'minus'
  | 'back'
  | 'info'
  | 'undo'
  | 'money'
  | 'check'
  | 'tick'
  | 'trash'
  | 'sun'
  | 'moon'
  | 'wifi'
  | 'camera'
  | 'upload';

const ICON_PATHS: Record<IconName, string> = {
  gear: 'M9.7 2h4.6l.55 2.5 1.8 1.05 2.49-.78 2.28 4-1.88 1.8v2.86l1.88 1.8-2.28 4-2.49-.78-1.8 1.05-.55 2.5H9.7l-.55-2.5-1.8-1.05-2.49.78-2.28-4 1.88-1.8v-2.86l-1.88-1.8 2.28-4 2.49.78 1.8-1.05ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  chart: 'M3 21h18M5 16v-5m7 5V4m7 12V8',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8m-8 4h6',
  download: 'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
  folder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v10H3ZM3 10h18',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 3c-.8.4-1 1-1 2m0 3h.05',
  store:
    'M3 10l2-7h14l2 7c0 4-6 4-6 0 0 4-6 4-6 0 0 4-6 4-6 0ZM5 13v8h14v-8m-9 8v-5h4v5',
  prev: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  screen: 'M4 4h16a1 1 0 0 1 1 1v12H3V5a1 1 0 0 1 1-1Zm5 17h6m-3-4v4',
  bus: 'M5 4q7-3 14 0v14H5ZM5 11h14m-7-7v7m-5 7v2.5M17 18v2.5M8 14.5h.2m7.8 0h.2',
  cup: 'M4 8h14v6a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6ZM18 9h1a3 3 0 0 1 0 6h-1M7 5V3m4 2V3m4 2V3',
  dots: 'M4 12h1m6.5 0h1m6.5 0h1',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
  calendar:
    'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7.5 3v4m9-4v4M3 10h18m-13.5 4H8m3.8 0h.4m3.8 0h.4m-9 3.5H8m3.8 0h.4',
  parcel:
    'M4 7h16l1 13q0 1-1 1H4q-1 0-1-1ZM8 9V6a4 4 0 0 1 8 0v3m-7 5.5 2 2 4-4',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  close: 'm6 6 12 12M6 18 18 6',
  edit: 'm14 5 4 4m-15 12 5-1L21 7l-4-4L4 16ZM13 21h8',
  phone:
    'M7 2.5h10q2 0 2 2v15q0 2-2 2H7q-2 0-2-2v-15q0-2 2-2ZM9 11l2 2 4-4m-4 9h2',
  receipt: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21ZM9 8h6m-6 4h6',
  sparkle: 'm12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8Z',
  home: 'M3.5 10 12 3l8.5 7v10.5h-6v-7h-5v7h-6Z',
  globe:
    'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z',
  offline:
    'm3 3 18 18M9 5.3A17.5 17.5 0 0 1 22 8m-20 0a17 17 0 0 1 3.6-1.9M5.5 12a11 11 0 0 1 4.1-1.7m5.1.2a9.6 9.6 0 0 1 3.8 1.5M9 16a5.5 5.5 0 0 1 6 0M12 20h.01',
  box: 'm12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10m-4.5-17.5 9 5V13',
  book: 'M5 5a2.5 2.5 0 0 1 2.5-2.5H19v19H7.5A2.5 2.5 0 0 1 5 19ZM5 19a2.5 2.5 0 0 1 2.5-2.5H19M9 7h6m-6 4h4',
  calc: 'M6 2.5h12q2 0 2 2v15q0 2-2 2H6q-2 0-2-2v-15q0-2 2-2Zm2 4h8m-8 5h.1m3.9 0h.1m3.9 0h.1M8 15h.1m3.9 0h.1m3.9 0v3M8 18h.1m3.9 0h.1',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  back: 'M20 12H4m7-7-7 7 7 7',
  info: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 11v5.2M12 7.7h.01',
  undo: 'm9 4-6 6 6 6m-6-6h12a6 6 0 0 1 0 12',
  money:
    'M5 5h14a2 2 0 0 1 2 2v12H5a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 5 3h12m4 7h-6a2 2 0 0 0 0 4h6m-5.5-2h.1',
  check: 'm4.5 12.5 5 5 10-11',
  tick: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM7.5 12l3 3 6-6',
  trash:
    'M4 7h16m-10 4v6m4-6v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4',
  moon: 'M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z',
  wifi: 'M2.5 8.5a15 15 0 0 1 19 0M5.8 12.2a10 10 0 0 1 12.4 0M9.2 15.8a5.2 5.2 0 0 1 5.6 0M12 19.5h.01',
  camera:
    'M4 8a2 2 0 0 1 2-2h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  upload: 'M12 15V3m-5 5 5-5 5 5M3 16v5h18v-5',
};

export interface IconProps {
  name: IconName;
  className?: string;
}

export function Icon({ name, className }: IconProps) {
  return (
    <svg
      className={className ? `kw-icon ${className}` : 'kw-icon'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
