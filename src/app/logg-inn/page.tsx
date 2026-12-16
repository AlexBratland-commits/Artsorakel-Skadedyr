import type { Metadata } from "next";
import OcabLogo from "@/components/OcabLogo";
import LoggInnSkjema from "@/components/LoggInnSkjema";
import { tilgangKreves, tilgangskoder } from "@/lib/server/access";
import { tryggNeste } from "@/lib/server/beskyttelse";

export const metadata: Metadata = {
  title: "Logg inn",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

// Leser miljøvariabler og ?neste= ved hver forespørsel.
export const dynamic = "force-dynamic";

/**
 * Innloggingssiden. Proxy-en (src/proxy.ts) sender alle uten gyldig sesjon
 * hit, og sender innloggede videre. Selve passordet sjekkes på serveren i
 * /api/tilgang – det finnes aldri i koden som sendes til nettleseren.
 */
export default async function LoggInn({ searchParams }: { searchParams: Promise<{ neste?: string | string[] }> }) {
  const { neste } = await searchParams;
  const maal = tryggNeste(Array.isArray(neste) ? neste[0] : neste);
  // På Vercel uten ARTSORAKEL_TILGANGSKODE er appen låst (ingen kan logge inn).
  const ikkeSattOpp = tilgangKreves() && tilgangskoder().length === 0;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10 sm:px-6">
      <main id="innhold" className="animate-slip-in rounded-card surface p-6 shadow-lifted sm:p-8">
        <OcabLogo height={26} />
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-ocab-900 dark:text-white">Artsorakel</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Intern testversjon. Logg inn med passordet du har fått.
        </p>
        <LoggInnSkjema neste={maal} ikkeSattOpp={ikkeSattOpp} />
      </main>
      <p className="mt-6 text-center text-xs text-muted">Kun for inviterte brukere.</p>
    </div>
  );
}
