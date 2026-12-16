/**
 * Passordbeskyttelse av hele appen: proxy.ts kontrollerer sesjonen på
 * serveren for hver forespørsel. Uten gyldig sesjon sendes sider til
 * /logg-inn og API-er svarer 401 – også sider, statiske filer og AI-API-ene.
 * I Vercel Production/Preview er appen låst hvis passordet ikke er satt.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const BASE = "http://localhost:3000";

beforeEach(() => {
  vi.stubEnv("ARTSORAKEL_HEMMELIGHET", "lang-hemmelighet-for-test-123");
  vi.stubEnv("ARTSORAKEL_TILGANGSKODE", "riktig-passord-123");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("EVAL_MODE", "");
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

async function last() {
  vi.resetModules();
  return {
    proxy: (await import("@/proxy")).proxy,
    tilgang: await import("@/app/api/tilgang/route"),
    beskyttelse: await import("@/lib/server/beskyttelse"),
  };
}

const req = (sti: string, cookie?: string, init: { method?: string; body?: string } = {}) =>
  new NextRequest(`${BASE}${sti}`, {
    method: init.method ?? "GET",
    body: init.body,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(init.body ? { "content-type": "application/json", origin: BASE } : {}),
      "x-forwarded-for": "203.0.113.50",
    },
  });

/** Logger inn via det ekte API-et og returnerer cookie-headeren. */
async function loggInn(passord = "riktig-passord-123") {
  const { tilgang } = await last();
  const res = await tilgang.POST(req("/api/tilgang", undefined, { method: "POST", body: JSON.stringify({ kode: passord }) }));
  const satt = res.headers.get("set-cookie") ?? "";
  return { status: res.status, cookie: satt.split(";")[0], satt };
}

const slippesGjennom = (res: Response) => res.headers.get("x-middleware-next") === "1";

const SIDER = ["/", "/personvern", "/?visning=resultat", "/manifest.webmanifest", "/sw.js", "/icons/icon-512.png", "/icons/ocab-logo-slagord.png", "/ukjent-side"];
const API = ["/api/analyze", "/api/assistent", "/api/ask-about-findings"];

describe("uten innlogging", () => {
  it("sider og filer sendes til innloggingssiden, med ønsket adresse tatt vare på", async () => {
    const { proxy } = await last();
    for (const sti of SIDER) {
      const res = await proxy(req(sti));
      expect(res.status, sti).toBe(307);
      const til = new URL(res.headers.get("location")!);
      expect(til.pathname, sti).toBe("/logg-inn");
      expect(til.searchParams.get("neste"), sti).toBe(sti);
      expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    }
  });

  it("API-ene – også AI-funksjonene – svarer 401 uten å slippe forespørselen videre", async () => {
    const { proxy } = await last();
    for (const sti of API) {
      for (const method of ["GET", "POST"]) {
        const res = await proxy(req(sti, undefined, { method }));
        expect(res.status, `${method} ${sti}`).toBe(401);
        expect(slippesGjennom(res)).toBe(false);
        expect(await res.json()).toMatchObject({ kode: "tilgang_kreves" });
      }
    }
  });

  it("bare innloggingen, robots.txt, faneikonet og logoen på innloggingssiden er åpne", async () => {
    const { proxy } = await last();
    for (const sti of ["/logg-inn", "/logg-inn?neste=%2F", "/api/tilgang", "/robots.txt", "/favicon.ico", "/icons/favicon-32.png", "/icons/ocab-logo-merke.png"]) {
      expect(slippesGjennom(await proxy(req(sti))), sti).toBe(true);
    }
    const { proxy: p2 } = await last();
    expect((await p2(req("/api/tilgang", undefined, { method: "POST" }))).headers.get("x-middleware-next")).toBe("1");
  });

  it("feil, endret eller utdatert sesjon gir ikke tilgang", async () => {
    const { cookie } = await loggInn();
    const [navn, verdi] = cookie.split("=");
    const [data, sig] = verdi.split(".");
    const forfalsket = Buffer.from(JSON.stringify({ v: 1, sid: "x", exp: Date.now() + 1e9, k: "abc" })).toString("base64url");
    const { proxy } = await last();
    for (const c of [`${navn}=tull`, `${navn}=${data}.${sig.slice(0, -2)}xx`, `${navn}=${forfalsket}.${sig}`, `annen_cookie=${verdi}`]) {
      expect((await proxy(req("/", c))).status, c).toBe(307);
      expect((await proxy(req("/api/analyze", c, { method: "POST" }))).status, c).toBe(401);
    }
    // Byttes passordet, gjelder ikke gamle innlogginger lenger
    vi.stubEnv("ARTSORAKEL_TILGANGSKODE", "nytt-passord-456");
    const { proxy: p2 } = await last();
    expect((await p2(req("/", cookie))).status).toBe(307);
  });
});

describe("med innlogging", () => {
  it("feil passord gir ingen sesjon; riktig passord gir sikker cookie og tilgang til alt", async () => {
    const feil = await loggInn("feil-passord");
    expect(feil.status).toBe(401);
    expect(feil.satt).toBe("");

    const { status, cookie, satt } = await loggInn();
    expect(status).toBe(200);
    expect(satt).toMatch(/HttpOnly/i);
    expect(satt).toMatch(/SameSite=lax/i);
    expect(satt).toMatch(/Path=\//);

    const { proxy } = await last();
    for (const sti of [...SIDER, ...API]) {
      expect(slippesGjennom(await proxy(req(sti, cookie))), sti).toBe(true);
    }
  });

  it("innlogget på /logg-inn sendes videre til ønsket side (bare trygge, interne adresser)", async () => {
    const { cookie } = await loggInn();
    const { proxy } = await last();
    const til = async (neste: string) => new URL((await proxy(req(`/logg-inn?neste=${encodeURIComponent(neste)}`, cookie))).headers.get("location")!);
    expect((await til("/personvern")).pathname).toBe("/personvern");
    for (const farlig of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/logg-inn"]) {
      const u = await til(farlig);
      expect(u.origin, farlig).toBe(BASE);
      expect(u.pathname, farlig).toBe("/");
    }
  });
});

describe("Vercel uten passord: låst, ikke åpen", () => {
  it.each(["production", "preview"])("%s: alt er stengt, og innlogging svarer at passordet mangler", async (miljo) => {
    vi.stubEnv("VERCEL_ENV", miljo);
    vi.stubEnv("ARTSORAKEL_TILGANGSKODE", "");
    const { proxy, tilgang } = await last();
    expect((await proxy(req("/"))).status).toBe(307);
    expect((await proxy(req("/api/analyze", undefined, { method: "POST" }))).status).toBe(401);
    const res = await tilgang.POST(req("/api/tilgang", undefined, { method: "POST", body: JSON.stringify({ kode: "" }) }));
    expect(res.status).toBe(503);
    const oppsett = await import("@/lib/server/oppsett");
    expect(oppsett.manglendeSikkerhetsoppsett()).toContain("ARTSORAKEL_TILGANGSKODE");
  });

  it("lokal utvikling uten passord er fortsatt åpen, som før", async () => {
    vi.stubEnv("ARTSORAKEL_TILGANGSKODE", "");
    const { proxy } = await last();
    expect(slippesGjennom(await proxy(req("/")))).toBe(true);
    expect(slippesGjennom(await proxy(req("/api/analyze", undefined, { method: "POST" })))).toBe(true);
  });
});

describe("trygg videresending", () => {
  it("tryggNeste godtar bare interne stier", async () => {
    const { beskyttelse } = await last();
    const t = beskyttelse.tryggNeste;
    expect(t("/personvern?x=1#a")).toBe("/personvern?x=1#a");
    for (const v of [null, "", "personvern", "//evil.example", "/\\evil", "https://evil.example", "javascript:x", "/logg-inn", "/logg-inn?neste=/", " /x", "/%2F%2Fevil.example"]) {
      expect(t(v as string | null), String(v)).toBe("/");
    }
  });
});
