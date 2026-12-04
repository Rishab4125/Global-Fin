// Parsers for the free end-of-day files. Pure text in, plain rows out, so they are tested without the network.

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

/** "01-Dec-2026" -> "2026-12-01"; null when it is not that shape. */
export function parseDmyMon(s: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s.trim());
  const mon = m ? MONTHS[m[2].toLowerCase()] : undefined;
  return m && mon ? `${m[3]}-${mon}-${m[1].padStart(2, "0")}` : null;
}

const num = (s: string | undefined) => {
  const n = Number((s ?? "").replace(/,/g, "").trim());
  return s && s.trim() !== "-" && Number.isFinite(n) && n > 0 ? n : null;
};

export interface NavRow {
  code: string;
  /** ISIN of the growth (or payout) units, and of the IDCW reinvestment units. Either can be missing. */
  isins: string[];
  name: string;
  nav: number;
  asOf: string;
  /** AMFI category the scheme sits under, e.g. "Equity Scheme - Mid Cap Fund". */
  category: string | null;
  /** "Direct Plan", "Regular Plan" and "Growth Option" etc. when the file gives them in their own columns. */
  plan?: string;
  option?: string;
}

/**
 * AMFI NAVAll.txt: semicolon rows `code;isin;isin;name;[plan;option;]nav;date`, with section lines in between such as
 * "Open Ended Schemes(Equity Scheme - Mid Cap Fund)". Rows with no usable NAV or date are skipped.
 */
export function parseAmfiNav(text: string): NavRow[] {
  const out: NavRow[] = [];
  let category: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const sec = /^(?:Open|Close|Interval)\s+Ended Schemes?\s*\((.+)\)$/i.exec(line);
    if (sec) {
      category = sec[1].trim();
      continue;
    }
    const f = line.split(";");
    if (f.length < 6 || !/^\d+$/.test(f[0].trim())) continue;
    const nav = num(f[f.length - 2]);
    const asOf = parseDmyMon(f[f.length - 1]);
    if (nav === null || !asOf) continue;
    const isins = [f[1], f[2]].map((x) => x.trim()).filter((x) => /^IN[A-Z0-9]{10}$/.test(x));
    const row: NavRow = { code: f[0].trim(), isins, name: f[3].trim(), nav, asOf, category };
    if (f.length >= 8) {
      row.plan = f[4].trim();
      row.option = f[5].trim();
    }
    out.push(row);
  }
  return out;
}

export interface CloseRow {
  symbol: string;
  series: string;
  close: number;
  prevClose: number | null;
  asOf: string;
}

/** NSE sec_bhavdata_full csv: header `SYMBOL, SERIES, DATE1, PREV_CLOSE, ..., CLOSE_PRICE, ...`. Cash-market series only. */
export function parseNseBhavcopy(text: string): CloseRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const head = lines[0].split(",").map((h) => h.trim().toUpperCase());
  const ix = (n: string) => head.indexOf(n);
  const [iSym, iSer, iDate, iPrev, iClose] = ["SYMBOL", "SERIES", "DATE1", "PREV_CLOSE", "CLOSE_PRICE"].map(ix);
  if ([iSym, iSer, iDate, iClose].some((i) => i < 0)) return [];
  const out: CloseRow[] = [];
  for (const line of lines.slice(1)) {
    const f = line.split(",").map((x) => x.trim());
    const series = f[iSer];
    if (series !== "EQ" && series !== "BE") continue;
    const close = num(f[iClose]);
    const asOf = parseDmyMon(f[iDate]);
    if (close === null || !asOf) continue;
    out.push({ symbol: f[iSym].toUpperCase(), series, close, prevClose: iPrev >= 0 ? num(f[iPrev]) : null, asOf });
  }
  return out;
}

/** NSE EQUITY_L.csv: symbol -> ISIN, so a holding saved with an ISIN can find its NSE price. */
export function parseEquityList(text: string): Map<string, string> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = (lines[0] ?? "").split(",").map((h) => h.trim().toUpperCase());
  const iSym = head.indexOf("SYMBOL");
  const iIsin = head.indexOf("ISIN NUMBER");
  const out = new Map<string, string>();
  if (iSym < 0 || iIsin < 0) return out;
  for (const line of lines.slice(1)) {
    const f = line.split(",").map((x) => x.trim());
    if (/^IN[A-Z0-9]{10}$/.test(f[iIsin] ?? "")) out.set(f[iSym].toUpperCase(), f[iIsin]);
  }
  return out;
}
