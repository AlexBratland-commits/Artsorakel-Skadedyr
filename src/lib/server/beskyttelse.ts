/**
 * Passordbeskyttelse av hele appen (brukes av src/proxy.ts).
 *
 * Alt krever innlogging, bortsett fra det som trengs for å logge inn:
 * innloggingssiden, innloggings-API-et, robots.txt, faneikonet og logoen som
 * vises på innloggingssiden. Byggets egne JS-/CSS-filer (/_next/static)
 * holdes utenfor proxy-en i matcheren.
 */

export const INNLOGGING = "/logg-inn";

/** Svarhode som ber søkemotorer la være å indeksere eller følge lenker. */
export const NOINDEX = "noindex, nofollow, noarchive";

const OFFENTLIGE = new Set([
  INNLOGGING,
  "/api/tilgang",
  "/robots.txt",
  "/favicon.ico",
  "/icons/favicon-32.png",
  "/icons/ocab-logo-merke.png",
]);

/** Kan stien nås uten innlogging? Bare eksakte stier – ingen prefikser. */
export function erOffentlig(sti: string): boolean {
  const uten = sti.length > 1 ? sti.replace(/\/+$/, "") : sti;
  return OFFENTLIGE.has(uten);
}

/**
 * Hvor brukeren sendes etter innlogging. Bare interne stier på samme side
 * godtas – aldri andre domener («//…», «/\…», «https:…»), så innloggingen
 * ikke kan misbrukes til å sende folk videre til falske sider.
 */
export function tryggNeste(neste: string | null | undefined): string {
  if (typeof neste !== "string" || !neste.startsWith("/") || neste.length > 2000) return "/";
  let dekodet: string;
  try {
    dekodet = decodeURIComponent(neste);
  } catch {
    return "/";
  }
  if (/^\/[/\\]/.test(neste) || /^\/[/\\]/.test(dekodet) || /[\\\u0000-\u001f]/.test(dekodet)) return "/";
  const sti = neste.split(/[?#]/)[0];
  if (erOffentlig(sti) && sti !== "/") return "/";
  return neste;
}
