import { parseMfapi, type NavPoint } from "./benchmarks";

/**
 * Daily NAV history of a benchmark's index fund from the free mfapi.in service, kept for six hours by Next so the page
 * does not call it on every visit. Null when it cannot be fetched; the comparison then says it is unavailable.
 */
export async function loadBenchmarkSeries(code: number): Promise<NavPoint[] | null> {
  try {
    const res = await fetch(`https://api.mfapi.in/mf/${code}`, { next: { revalidate: 21_600 }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const series = parseMfapi(await res.json());
    return series.length ? series : null;
  } catch (e) {
    console.error("Could not load benchmark history.", e);
    return null;
  }
}
