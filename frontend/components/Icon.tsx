// Iconos SVG locales (mismos trazos que la interfaz de v4); sin bibliotecas ni CDN.
const PATHS = {
  shield: <><path d="M12 3 4 6v6c0 4.5 5.4 8.1 8 9 2.6-.9 8-4.5 8-9V6l-8-3Z" /><path d="m8.5 12 2.4 2.4 4.6-4.8" /></>,
  folder: <><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3V7Z" /><path d="M3 11h18" /></>,
  identity: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8" cy="10" r="2" /><path d="M5 16c0-3 6-3 6 0m3-6h4m-4 4h4" /></>,
  archive: <><rect x="3" y="3" width="18" height="4" rx="1" /><path d="M5 7v13h14V7M10 11h4" /></>,
  edit: <path d="m15 4 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14l-1 7 6-2" />,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5M8 10.5h5" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  chat: <><path d="M21 14a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8Z" /><path d="M7 8h10M7 12h6" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12.4 2.8 2.8L16.2 9.6" /></>,
  network: <><rect x="8" y="2" width="8" height="5" rx="1" /><rect x="2" y="17" width="7" height="5" rx="1" /><rect x="15" y="17" width="7" height="5" rx="1" /><path d="M12 7v5M5.5 17v-5h13v5" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  home: <><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /></>,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, label }: { name: IconName; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round"
         strokeLinejoin="round" aria-hidden={label ? undefined : true} role={label ? "img" : undefined}
         aria-label={label} width={20} height={20}>
      {PATHS[name]}
    </svg>
  );
}
