import type { MetadataRoute } from "next";

/**
 * Artsorakel er en privat, passordbeskyttet testapp: ingen søkemotorer skal
 * hente noe. Beskyttelsen hviler ikke på dette – alt krever innlogging
 * (src/proxy.ts), og alle svar har X-Robots-Tag: noindex.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
