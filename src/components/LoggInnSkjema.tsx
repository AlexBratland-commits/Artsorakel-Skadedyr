"use client";

import { useState } from "react";
import { nettverksfeil } from "@/lib/client-errors";

/**
 * Passordskjema på innloggingssiden. Passordet sendes til /api/tilgang og
 * sjekkes bare på serveren; ved riktig passord settes en HttpOnly-cookie,
 * og siden lastes på nytt der brukeren ville.
 */
export default function LoggInnSkjema({ neste, ikkeSattOpp }: { neste: string; ikkeSattOpp: boolean }) {
  const [passord, setPassord] = useState("");
  const [venter, setVenter] = useState(false);
  const [feil, setFeil] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passord.trim() || venter) return;
    setVenter(true);
    setFeil(null);
    try {
      const res = await fetch("/api/tilgang", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kode: passord }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) throw new Error("Feil passord. Prøv igjen.");
      if (!res.ok) throw new Error(data?.error ?? "Kunne ikke logge inn. Prøv igjen.");
      // Full innlasting, så serveren ser den nye sesjonen.
      window.location.replace(neste);
    } catch (error) {
      setFeil(nettverksfeil(error, "Kunne ikke logge inn. Prøv igjen."));
      setPassord("");
      setVenter(false);
    }
  };

  if (ikkeSattOpp) {
    return (
      <p role="alert" className="mt-6 rounded-lg bg-[color:var(--surface-sunken)] px-4 py-3 text-sm">
        Innlogging er ikke satt opp på serveren ennå. Kontakt den som administrerer Artsorakel.
      </p>
    );
  }

  return (
    <form onSubmit={send} className="mt-6" aria-label="Logg inn">
      <label htmlFor="passord" className="block text-sm font-semibold">
        Passord
      </label>
      <input
        id="passord"
        name="passord"
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        value={passord}
        onChange={(e) => setPassord(e.target.value.slice(0, 200))}
        disabled={venter}
        aria-invalid={feil ? true : undefined}
        aria-describedby={feil ? "passord-feil" : undefined}
        className="mt-2 w-full rounded-lg border hairline bg-[color:var(--surface)] px-4 py-3 text-base shadow-flat disabled:opacity-50"
      />
      <p id="passord-feil" role="alert" className="mt-2 min-h-5 text-sm text-grad-hoy">
        {feil}
      </p>
      <button
        type="submit"
        disabled={venter || !passord.trim()}
        className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-ocab-900 px-6 py-3 font-semibold text-white shadow-raised transition hover:bg-ocab-950 disabled:opacity-50 dark:bg-ocab-200 dark:text-ocab-950 dark:hover:bg-white"
      >
        {venter ? "Logger inn …" : "Logg inn"}
      </button>
    </form>
  );
}
