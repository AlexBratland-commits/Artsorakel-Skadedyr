# Passordbeskyttelse av Artsorakel

Artsorakel er en privat testapp. Alt krever innlogging med et felles passord –
uten brukerkontoer og uten Vercels betalte «Password Protection».

## Slik virker det

- **`src/proxy.ts`** kjører på serveren for hver forespørsel (Next.js 16, Node.js).
  - Sider og filer uten gyldig sesjon sendes til **`/logg-inn`** (med `?neste=` for siden man ville til).
  - API-er uten gyldig sesjon svarer **401** – også AI-funksjonene (`/api/analyze`,
    `/api/assistent`, `/api/ask-about-findings`). API-ene sjekker sesjonen i tillegg selv.
  - Bare dette er åpent: `/logg-inn`, `/api/tilgang` (innlogging), `/robots.txt`, faneikonet,
    Ocab-logoen på innloggingssiden og byggets egne JS-/CSS-filer (`/_next/static`).
- **Passordet** ligger bare i miljøvariabelen `ARTSORAKEL_TILGANGSKODE` på serveren. Det sjekkes
  i `/api/tilgang` med sammenligning i konstant tid og sendes aldri til nettleseren.
- **Sesjonen** er en signert cookie (`artsorakel_tilgang`): `HttpOnly`, `Secure`, `SameSite=Lax`,
  gyldig i 90 dager. Den er signert med `ARTSORAKEL_HEMMELIGHET` og kan ikke forfalskes. Byttes
  passordet, blir alle gamle innlogginger ugyldige.
- **Forsøksgrense:** 10 innloggingsforsøk per 15 minutter per IP-adresse (Upstash). Svarer
  Upstash ikke, stoppes innlogging midlertidig i stedet for å la passordet gjettes fritt.
- **Låst som standard:** i Vercel Production og Preview er hele appen låst hvis passordet mangler.
- **Søkemotorer:** `X-Robots-Tag: noindex, nofollow, noarchive` på alle svar,
  `<meta name="robots" content="noindex, nofollow">` og `robots.txt` med `Disallow: /`.
  Beskyttelsen hviler ikke på robots.txt – innholdet ligger bak innlogging.

## Aktivering i Vercel

1. *Settings* → *Environment Variables*. Kontroller at disse finnes for **Production og Preview**:
   - `ARTSORAKEL_TILGANGSKODE` – passordet du deler (minst 12 tegn). Kryss av for *Sensitive*.
   - `ARTSORAKEL_HEMMELIGHET` – lang, tilfeldig tekst (minst 40 tegn), *Sensitive*. Finnes allerede.
   - Upstash (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) – finnes allerede.
2. Legg inn variablene **før** endringen merges, og deploy på nytt (*Deployments* → *Redeploy*),
   ellers er appen låst.
3. Test Preview: åpne lenken i et privat vindu → innloggingssiden vises → feil passord avvises →
   riktig passord gir appen.
4. Når alt virker i Production: *Settings* → *Deployment Protection* → slå av
   *Vercel Authentication*. Da trenger besøkende bare appens eget passord.

Bytte passord: endre verdien og deploy på nytt. Alle logges ut og må bruke det nye.
For å bytte uten avbrudd: sett `gammelt,nytt`, del det nye, og fjern det gamle senere.

## Fjerne søkeresultater fra Google

Innholdet er nå bak innlogging, så Google kan ikke hente det på nytt. Gamle treff forsvinner
av seg selv over tid, men det går raskere slik:

- **Uten å eie domenet:** Googles verktøy «Fjern utdatert innhold»
  (<https://search.google.com/search-console/remove-outdated-content>). Lim inn adressen til
  treffet. Siden viser nå bare innloggingen, så Google godtar fjerningen.
- **Med eget domene:** verifiser domenet i Google Search Console og bruk
  *Indeksering* → *Fjerninger* → *Ny forespørsel*. Det skjuler treffene i omtrent 6 måneder;
  `noindex` sørger for at de ikke kommer tilbake.
- Søk etter `site:<din-adresse>.vercel.app` for å se hva som eventuelt ligger inne.
