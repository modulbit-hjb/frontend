// Jednoduché ikony (stroke, 24×24). Barvu berou z textu (currentColor).
const P = {
  jidlo: <><path d="M7 3v8a2 2 0 0 0 2 2v8" /><path d="M11 3v8a2 2 0 0 1-2 2" /><path d="M9 3v6" /><path d="M17 21V3c-2 1-3 4-3 7s1 4 3 4" /></>,
  pohyb: <><circle cx="13" cy="4" r="2" /><path d="M9 21l2-6 3 3v3" /><path d="M7 12l3-4 4 1 2 4 3 1" /><path d="M11 15l-1-4" /></>,
  operace: <><path d="M4 20l9-9" /><path d="M13 11l3-3 4 1-1 4-3 3" /><path d="M4 20h4" /></>,
  priprava: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1" /><path d="M9 11l2 2 4-4" /><path d="M9 17h6" /></>,
  konzilia: <><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3 3-5 6-5s6 2 6 5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 15c3 0 5 2 5 4" /></>,
  odbery: <><path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z" /><path d="M9 15a3 3 0 0 0 3 3" /></>,
  vysetreni: <><rect x="3" y="5" width="18" height="12" rx="2" /><circle cx="12" cy="11" r="3" /><path d="M8 21h8" /><path d="M12 17v4" /></>,
  leky: <><rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12.5)" /><path d="M10 8.5l4.5 6.5" /></>,
  vysledky: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 13h7M9 17h5" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  stop: <><circle cx="12" cy="12" r="9" /><path d="M6 18L18 6" /></>,
  otaznik: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7" /><circle cx="12" cy="17" r=".6" fill="currentColor" /></>,
  sestra: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /><path d="M12 3.5v3M10.5 5h3" /></>,
  zvuk: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9a4 4 0 0 1 0 6" /><path d="M18.5 6.5a8 8 0 0 1 0 11" /></>,
  pomalu: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 12h4" /></>,
  zastavit: <rect x="6" y="6" width="12" height="12" rx="2" />,
  zpet: <path d="M15 5l-7 7 7 7" />,
  dal: <path d="M9 5l7 7-7 7" />,
  nastaveni: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>,
  zvonek: <><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  zmena: <><path d="M4 12a8 8 0 0 1 14-5.3L20 9" /><path d="M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-14 5.3L4 15" /><path d="M4 20v-5h5" /></>,
  zavrit: <path d="M6 6l12 12M18 6L6 18" />,
  upravit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></>,
  nahrat: <><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 20h16" /></>,
  hodiny: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  tablet: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M11 18h2" /></>,
  archiv: <><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v11h14V9" /><path d="M10 13h4" /></>,
  zdroj: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
};

export default function Icon({ name, size = 24, className = '', title }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {P[name] ?? P.otaznik}
    </svg>
  );
}
