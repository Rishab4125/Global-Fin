import { BriefcaseBusiness, RefreshCw, Upload } from "lucide-react";
import Link from "next/link";
import { Amount } from "@/components/Amount";
import { FilterBar } from "@/components/FilterBar";
import { HideAmountsButton } from "@/components/HideAmountsButton";
import { ListSearch } from "@/components/ListSearch";
import { ParamSelect } from "@/components/ParamSelect";
import { SegmentLinks } from "@/components/SegmentLinks";
import { SortSelect } from "@/components/SortSelect";
import { EmptyState, SectionCard } from "@/components/ui";
import { unitsNow } from "@/domain/corporateActions";
import { todayIso } from "@/domain/dates";
import { ASSET_RULES } from "@/domain/taxRules";
import { requireUser } from "@/features/auth/session";
import { AddInvestment } from "@/features/holdings/AddInvestment";
import { freshnessBadge, termBadge } from "@/features/holdings/badges";
import { HoldingsGrid, type HoldingGroupData } from "@/features/holdings/HoldingsGrid";
import {
  buildHoldingRows,
  filterOptions,
  GROUP_OPTIONS,
  groupHoldingRows,
  searchRows,
  SORT_KEYS,
  sortHoldingRows,
  summarise,
  type GroupBy,
} from "@/features/holdings/list";
import { loadPortfolio } from "@/features/portfolio/data";
import { assetFlows, assetXirr } from "@/features/portfolio/returns";
import { loadValuations } from "@/features/prices/load";
import { RefreshPricesButton } from "@/features/prices/RefreshPricesButton";
import { filterQs, joinQs, readFilters } from "@/lib/filters";
import { formatDate, formatINRWhole, formatPercent, formatPrice, formatQty, gainClass } from "@/lib/format";
import { parseSort } from "@/lib/sort";

const VALUE_SORT_OPTIONS = [
  { value: "value:desc", label: "Value: high to low" },
  { value: "pl:desc", label: "Profit: high to low" },
  { value: "pl:asc", label: "Profit: low to high" },
  { value: "plp:desc", label: "Return %: high to low" },
  { value: "day:desc", label: "Today's change" },
];
const SORT_OPTIONS = [
  { value: "invested:desc", label: "Invested: high to low" },
  { value: "invested:asc", label: "Invested: low to high" },
  { value: "name:asc", label: "Name: A to Z" },
  { value: "qty:desc", label: "Quantity: high to low" },
  { value: "avg:desc", label: "Avg cost: high to low" },
  { value: "recent:desc", label: "Recently bought" },
];

export const metadata = { title: "Holdings" };

type Query = {
  q?: string;
  sort?: string;
  dir?: string;
  pf?: string;
  ty?: string;
  ex?: string;
  tag?: string;
  group?: string;
  view?: string;
  add?: string;
};

export default async function HoldingsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const user = await requireUser();
  const pf = await loadPortfolio(user.id);
  const today = todayIso();
  const valuations = await loadValuations(user.id, pf.assets);
  const priced = valuations.size > 0;

  const q = (query.q ?? "").trim();
  const sort = parseSort(query, SORT_KEYS, { key: priced ? "value" : "invested", dir: "desc" });
  const groupBy: GroupBy = GROUP_OPTIONS.some((o) => o.value === query.group) ? (query.group as GroupBy) : "none";
  const table = query.view === "table";

  const listAssets = pf.assets.map((a) => ({ id: a.id, type: a.type, name: a.name, tags: a.tags }));
  const options = filterOptions(listAssets);
  const filters = readFilters(query, ["pf", "ty", "ex", "tag"], {
    pf: pf.platforms,
    ty: options.categories,
    ex: options.exposures,
    tag: options.tags,
  });
  const fq = filterQs(filters);

  const { rows: built, portfolioTotal } = buildHoldingRows(
    pf.lots,
    pf.sold,
    new Map(listAssets.map((a) => [a.id, a])),
    unitsNow(pf.actions, today),
    { platform: filters.pf, category: filters.ty, exposure: filters.ex, tag: filters.tag },
    { valuations, today },
  );
  const rows = sortHoldingRows(searchRows(built, q), sort.key, sort.dir);
  const shownCost = rows.reduce((s, r) => s + r.cost, 0);
  // Value, invested and returns all come from the same valued holdings, so returns is exactly value minus invested.
  const sm = summarise(rows);
  const groups = groupHoldingRows(rows, groupBy);
  // XIRR is for the whole holding, whatever platform filter is on, so it is the same number in every view.
  const heldQty = new Map(pf.holdings.map((h) => [h.id, h.qty]));
  const xirrFor = (id: string) => {
    const v = valuations.get(id);
    if (!v) return null;
    const value = v.kind === "price" ? (heldQty.get(id) ?? 0) * v.price : v.value;
    return assetXirr(assetFlows(id, pf.lots, pf.saleEvents, pf.actions, value, today));
  };
  const share = (cost: number) => (portfolioTotal > 0 ? formatPercent((cost / portfolioTotal) * 100) : "–");

  const data: HoldingGroupData[] = groups.map((g) => ({
    title: g.key,
    subtotal: formatINRWhole(g.cost),
    share: share(g.cost),
    rows: g.rows.map((h) => ({
      value: h.value === null ? null : formatINRWhole(h.value),
      unrealised: h.unrealised === null ? null : formatINRWhole(h.unrealised, { sign: true }),
      returnPct: h.returnPct === null ? null : formatPercent(h.returnPct, { sign: true }),
      gainTone: h.unrealised === null ? "text-muted" : gainClass(h.unrealised),
      dayPct: h.dayPct === null ? null : formatPercent(h.dayPct, { sign: true }),
      dayTone: h.dayPct === null ? "text-muted" : gainClass(h.dayPct),
      xirr: xirrFor(h.id) === null ? null : formatPercent(xirrFor(h.id) as number, { sign: true }),
      xirrTone: xirrFor(h.id) === null ? "text-muted" : gainClass(xirrFor(h.id) as number),
      badges: [termBadge(h), freshnessBadge(h, today)].filter((b): b is NonNullable<typeof b> => b !== null),
      id: h.id,
      name: h.name,
      category: ASSET_RULES[h.type].category,
      platforms: h.platforms,
      qty: formatQty(h.qty, h.type),
      avgCost: formatPrice(h.avgCost, { crypto: h.type === "crypto" }),
      cost: formatINRWhole(h.cost),
      share: share(h.cost),
      tags: h.tags,
    })),
  }));

  // Every control keeps the others' choices in the address.
  const qQs = q ? `q=${encodeURIComponent(q)}` : "";
  const groupQs = groupBy === "none" ? "" : `group=${groupBy}`;
  const viewQs = table ? "view=table" : "";
  const sortQs = `sort=${sort.key}&dir=${sort.dir}`;
  const viewHref = (view: "cards" | "table") =>
    `/holdings?${joinQs(qQs, fq, groupQs, sortQs, view === "table" ? "view=table" : "")}`;

  const hasAny = pf.holdings.length > 0;

  return (
    <div>
      <AddInvestment
        key={query.add ? "add" : "list"}
        defaultOpen={!!query.add}
        today={today}
        platforms={pf.platforms}
        defaultPlatform={pf.lastPlatform}
        title="Holdings"
        description={hasAny ? "What you hold, where, and what it cost." : "Record what you own."}
        actions={
          <>
            {hasAny && <RefreshPricesButton />}
            <Link href="/holdings/import" aria-label="Import trades" title="Import trades" className="btn-ghost shrink-0 max-sm:!w-10 max-sm:!min-w-10 max-sm:!px-0">
              <Upload size={16} />
              <span className="hidden sm:inline">Import trades</span>
            </Link>
            <Link href="/holdings/sync" aria-label="Sync" title="Sync" className="btn-ghost shrink-0 max-sm:!w-10 max-sm:!min-w-10 max-sm:!px-0">
              <RefreshCw size={16} />
              <span className="hidden sm:inline">Sync</span>
            </Link>
          </>
        }
      >
        {hasAny && (
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <ListSearch
              q={q}
              basePath="/holdings"
              query={joinQs(sortQs, fq, groupQs, viewQs)}
              placeholder="Search name, platform or tag"
            />
            <div className="flex flex-wrap items-center gap-3 sm:contents">
              <SortSelect options={priced ? [...VALUE_SORT_OPTIONS, ...SORT_OPTIONS] : SORT_OPTIONS} value={`${sort.key}:${sort.dir}`} basePath="/holdings" query={joinQs(qQs, fq, groupQs, viewQs)} />
              <ParamSelect param="group" label="Group holdings" value={groupBy} defaultValue="none" options={GROUP_OPTIONS} />
              <div className="hidden lg:block">
                <SegmentLinks
                  label="Holdings layout"
                  className=""
                  items={[
                    { href: viewHref("cards"), label: "Cards", active: !table },
                    { href: viewHref("table"), label: "Table", active: table },
                  ]}
                />
              </div>
              <div className="shrink-0 sm:contents">
                <FilterBar
                  basePath="/holdings"
                  selected={filters}
                  groups={[
                    { id: "ty", label: "Category", options: options.categories.length > 1 ? options.categories : [] },
                    { id: "pf", label: "Platform", options: pf.platforms },
                    { id: "ex", label: "Exposure", options: options.exposures.length > 1 ? options.exposures : [] },
                    { id: "tag", label: "Tag", options: options.tags },
                  ]}
                />
              </div>
            </div>
          </div>
        )}
      </AddInvestment>

      {hasAny &&
        (sm.valuedCount > 0 ? (
          <section className="card mb-4" aria-label="Portfolio summary">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="t-label">Current value</p>
                <p className="t-hero mt-1">
                  <Amount>{formatINRWhole(sm.value)}</Amount>
                </p>
              </div>
              <HideAmountsButton />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-line pt-4 sm:grid-cols-3">
              <div className="min-w-0">
                <dt className="t-caption">Invested value</dt>
                <dd className="t-value num mt-0.5">
                  <Amount>{formatINRWhole(sm.invested)}</Amount>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="t-caption">Total returns</dt>
                <dd className={`t-value num mt-0.5 ${gainClass(sm.returns)}`}>
                  <Amount>{formatINRWhole(sm.returns, { sign: true })}</Amount>
                  {sm.returnsPct !== null && <span className="t-caption num"> ({formatPercent(sm.returnsPct, { sign: true })})</span>}
                </dd>
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <dt className="t-caption">1D returns</dt>
                <dd className={`t-value num mt-0.5 ${gainClass(sm.dayChange)}`}>
                  <Amount>{formatINRWhole(sm.dayChange, { sign: true })}</Amount>
                  {sm.dayPct !== null && <span className="t-caption num"> ({formatPercent(sm.dayPct, { sign: true })})</span>}
                </dd>
              </div>
            </dl>
            <p className="t-caption mt-4 border-t border-line pt-3">
              {sm.valuedCount} of {rows.length} {rows.length === 1 ? "holding" : "holdings"} valued
              {sm.unvaluedCount > 0 && (
                <>
                  {" "}
                  · {sm.unvaluedCount} left out (<Amount>{formatINRWhole(sm.unvaluedCost)}</Amount> invested, no price or value yet)
                </>
              )}
              {sm.asOf && <> · Prices as of {formatDate(sm.asOf)}</>}
            </p>
          </section>
        ) : (
          <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <p className="t-label">Total invested · by cost</p>
              <p className="t-kpi mt-1">
                <Amount>{formatINRWhole(shownCost)}</Amount>
              </p>
            </div>
            <div>
              <p className="t-label">Holdings</p>
              <p className="t-kpi num mt-1">
                {rows.length}
                {rows.length !== pf.holdings.length && <span className="t-caption"> of {pf.holdings.length}</span>}
              </p>
            </div>
            <div className="ml-auto">
              <HideAmountsButton />
            </div>
          </div>
        ))}

      <SectionCard flush>
        {!hasAny ? (
          <EmptyState icon={BriefcaseBusiness} title="No holdings yet" text="Press Add investment to record your first one." />
        ) : rows.length === 0 ? (
          <EmptyState icon={BriefcaseBusiness} title="No holdings match" text="Clear the search or filters to see all your holdings." />
        ) : (
          <HoldingsGrid groups={data} table={table} />
        )}
      </SectionCard>
      {hasAny && sm.valuedCount === 0 && (
        <p className="t-caption mt-3">
          No prices yet. Use Refresh prices at the top to load them, or open a holding to enter what it is worth.
        </p>
      )}
    </div>
  );
}
