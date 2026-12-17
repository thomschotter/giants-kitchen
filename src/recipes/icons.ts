// Picture icons for the recipe card: drawn here as small SVGs, so the recipe reads without words.
const W = (body: string) => `<svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" stroke="#3b2416" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
export const ICON: Record<string, string> = {
  egg: W(`<ellipse cx="22" cy="24" rx="10" ry="13" fill="#f6e8d2"/><path d="M34 30l6-4" /><circle cx="44" cy="44" r="14" fill="#4a4a52"/><path d="M58 44h4" stroke-width="5"/><ellipse cx="44" cy="44" rx="8" ry="7" fill="#fff"/><circle cx="45" cy="44" r="3.5" fill="#ffb21a" stroke="none"/>`),
  slice: W(`<path d="M6 50V30q0-12 14-12h12q14 0 14 12v20z" fill="#c47d3a"/><path d="M40 16l8 40" stroke="#9aa3ad" stroke-width="5"/><rect x="48" y="26" width="10" height="26" rx="3" fill="#f3dfb4"/>`),
  toast: W(`<rect x="22" y="8" width="20" height="22" rx="4" fill="#e8b46a"/><rect x="8" y="24" width="48" height="30" rx="8" fill="#c9d1d9"/><path d="M56 34h4v12" stroke-width="4"/><path d="M18 18q-3-5 0-10M48 18q3-5 0-10" stroke="#e2553f" stroke-width="2.5"/>`),
  butter: W(`<path d="M10 54V30q0-14 22-14t22 14v24z" fill="#e8b46a"/><path d="M16 44q16-6 32 0" stroke="#ffd25e" stroke-width="6"/><rect x="22" y="22" width="20" height="12" rx="3" fill="#fbe27a"/>`),
  plate: W(`<ellipse cx="32" cy="38" rx="28" ry="18" fill="#fafcfd"/><ellipse cx="32" cy="38" rx="20" ry="12" stroke="#5f8fc0" stroke-width="2.5"/><rect x="14" y="26" width="18" height="16" rx="3" fill="#e8b46a"/><ellipse cx="40" cy="38" rx="10" ry="7" fill="#fff"/><circle cx="41" cy="38" r="3.2" fill="#ffb21a" stroke="none"/>`),
  bell: W(`<path d="M14 46q0-26 18-26t18 26z" fill="#e8b84a"/><rect x="8" y="46" width="48" height="8" rx="3" fill="#6e4a2e"/><circle cx="32" cy="16" r="4" fill="#f3cf6a"/><path d="M10 20l-4-4M54 20l4-4" stroke-width="2.5"/>`),
  check: `<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="12" r="11" fill="#4caf50" stroke="#fff" stroke-width="2"/><path d="M6.5 12.5l3.5 3.5 7.5-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};
