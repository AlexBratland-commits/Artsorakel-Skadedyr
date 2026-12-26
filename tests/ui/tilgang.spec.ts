/**
 * Passordbeskyttet Artsorakel (testserver med ARTSORAKEL_TILGANGSKODE satt).
 * Hele appen krever innlogging: sider sendes til /logg-inn, API-er svarer
 * 401, og passordet finnes aldri i koden som sendes til nettleseren.
 * Falsk AI – ingen ekte AI-kall.
 */
import { expect, test } from "@playwright/test";
import { fangFeil, slettFil, testbilde } from "./helpers";

const PASSORD = "ansatt-kode-2026";

test("uten innlogging: innloggingsside med navn, passordfelt og knapp – ikke appen", async ({ page }) => {
  const svar = await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/logg-inn");
  expect(new URL(page.url()).searchParams.get("neste")).toBe("/");
  expect(svar!.headers()["x-robots-tag"]).toMatch(/noindex/);
  await expect(page.getByRole("heading", { name: "Artsorakel", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Passord")).toBeVisible();
  await expect(page.getByLabel("Passord")).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: "Logg inn" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ta bilde" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex.*nofollow/);
});

test("feil passord gir diskret feilmelding og ingen tilgang; riktig passord gir appen og en sikker cookie", async ({ page, context }) => {
  const feil = fangFeil(page);
  await page.goto("/");
  await page.getByLabel("Passord").fill("feil-passord");
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page.locator("#passord-feil")).toHaveText("Feil passord. Prøv igjen.");
  await expect(page.locator("#passord-feil")).toHaveAttribute("role", "alert");
  expect(new URL(page.url()).pathname).toBe("/logg-inn");
  expect(await context.cookies()).toEqual([]);

  await page.getByLabel("Passord").fill(PASSORD);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page.getByRole("button", { name: "Ta bilde" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");

  const [cookie] = await context.cookies();
  expect(cookie).toMatchObject({ name: "artsorakel_tilgang", httpOnly: true, secure: true, sameSite: "Lax", path: "/" });

  // Innloggingen huskes, og analysen virker som før
  await page.reload();
  await expect(page.getByRole("button", { name: "Ta bilde" })).toBeVisible();
  const bilde = await testbilde(3);
  await page.locator('input[type="file"]').setInputFiles(bilde);
  await page.getByRole("button", { name: "Artsbestem bildet" }).click();
  await expect(page.getByRole("heading", { name: "Husmus", level: 2 })).toBeVisible();
  slettFil(bilde);

  // Innlogget på /logg-inn sendes rett til appen
  await page.goto("/logg-inn");
  expect(new URL(page.url()).pathname).toBe("/");
  // Den eneste feilen er 401 fra det feile passordet
  expect(feil.filter((f) => !/401/.test(f))).toEqual([]);
});

test("lenke rett til en side: etter innlogging havner man på den siden", async ({ page }) => {
  await page.goto("/personvern");
  expect(new URL(page.url()).pathname).toBe("/logg-inn");
  await page.getByLabel("Passord").fill(PASSORD);
  await page.getByRole("button", { name: "Logg inn" }).click();
  await expect(page.getByRole("heading", { name: "Personvern i Artsorakel" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/personvern");
});

test("API-er og filer er stengt uten innlogging – også AI-funksjonene", async ({ request }) => {
  for (const sti of ["/api/analyze", "/api/assistent", "/api/ask-about-findings"]) {
    const res = await request.post(sti, { data: { messages: [{ role: "user", content: "Hei" }] } });
    expect(res.status(), sti).toBe(401);
    expect((await res.json()).kode).toBe("tilgang_kreves");
  }
  for (const sti of ["/manifest.webmanifest", "/sw.js", "/icons/icon-512.png", "/personvern"]) {
    const res = await request.get(sti, { maxRedirects: 0 });
    expect(res.status(), sti).toBe(307);
    expect(res.headers()["location"], sti).toContain("/logg-inn");
  }
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toMatch(/User-Agent: \*\s+Disallow: \//i);
});

test("passordet finnes ikke i HTML eller JavaScript som sendes til nettleseren", async ({ page, request }) => {
  const filer: string[] = [];
  page.on("response", (r) => filer.push(r.url()));
  await page.goto("/logg-inn");
  await page.waitForLoadState("networkidle");
  const innhold = await Promise.all(
    filer.filter((u) => u.startsWith("http://localhost:3202")).map(async (u) => (await request.get(u)).text().catch(() => ""))
  );
  expect(innhold.length).toBeGreaterThan(1);
  for (const tekst of innhold) expect(tekst).not.toContain(PASSORD);
});

for (const [navn, storrelse] of [["mobil", { width: 375, height: 667 }], ["PC", { width: 1280, height: 800 }]] as const) {
  test(`innloggingssiden passer på ${navn}`, async ({ page }) => {
    await page.setViewportSize(storrelse);
    await page.goto("/logg-inn");
    const knapp = page.getByRole("button", { name: "Logg inn" });
    await expect(knapp).toBeInViewport();
    await expect(page.getByLabel("Passord")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
