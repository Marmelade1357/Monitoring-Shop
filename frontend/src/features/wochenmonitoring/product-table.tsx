import { Fragment, useId } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronDownIcon, CircleCheckIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { CustomerRate } from "@/components/shared/customer-rate";
import { GoalProgress } from "@/components/shared/goal-progress";
import { ComputedHint } from "@/components/shared/computed-hint";
import { formatNumber, formatPercent } from "@/lib/format";
import type { WeekDay } from "@/lib/week-days";
import type { WeekSummaryItem } from "@/types/api";

export type SortKey = "order" | "pct" | "remaining" | "name";
export type SortDir = "asc" | "desc";
export interface SortState {
  key: SortKey;
  dir: SortDir;
}
interface Props {
  groups: { name: string; items: WeekSummaryItem[] }[];
  days: WeekDay[];
  sort: SortState;
  onSort: (next: SortState) => void;
  showDays?: boolean;
  showRates?: boolean;
  className?: string;
}

function ProductDetails({ item, days }: { item: WeekSummaryItem; days: WeekDay[] }) {
  return (
    <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1fr_1fr]">
      <div>
        <h4 className="mb-3 text-sm font-semibold">Tageswerte · {item.name}</h4>
        <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {days.map((day) => (
            <div
              key={day.date}
              className={cn("rounded-md border bg-card p-3 text-center", day.isToday && "border-primary/40")}
            >
              <dt className="text-xs text-muted-foreground">
                {day.label}
                <span className="mt-1 block">{day.dayMonth}</span>
              </dt>
              <dd className="mt-2 text-lg font-semibold">
                {day.isFuture ? "–" : formatNumber(item.dayQuantities[day.index] ?? 0)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="space-y-3">
        <h4 className="text-sm font-semibold">Kundenrate</h4>
        <CustomerRate item={item} />
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          Kunden je Abschluss. Je weniger Kunden für einen Abschluss benötigt werden, desto besser. „Soll“ ist
          der angestrebte Wert.
        </p>
        {item.isComputed && (
          <p className="text-xs text-muted-foreground">
            Dieses Produkt enthält automatisch berechnete Beiträge. Seine Bestandteile werden auch als
            einzelne Produkte angezeigt.
          </p>
        )}
      </div>
    </div>
  );
}

export function ProductTable({ groups, days, showDays = false, showRates = false, className }: Props) {
  const [params, setParams] = useSearchParams();
  const selected = params.get("produkt");
  const id = useId();
  function toggle(productId: number) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (next.get("produkt") === String(productId)) next.delete("produkt");
      else next.set("produkt", String(productId));
      return next;
    });
  }
  const cols = 5 + (showDays ? days.length : 0) + (showRates ? 1 : 0);
  return (
    <div className={className}>
      <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Teamfortschritt je Produkt, nach Kategorien gruppiert</caption>
          <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="min-w-48 px-5 py-4 text-left font-medium">
                Produkt
              </th>
              {showDays &&
                days.map((d) => (
                  <th scope="col" key={d.date} className="min-w-12 px-2 py-4 text-right font-medium">
                    {d.label}
                  </th>
                ))}
              <th scope="col" className="min-w-28 px-4 py-4 text-right font-medium">
                Ist / Ziel
              </th>
              <th scope="col" className="min-w-40 px-4 py-4 text-left font-medium">
                Fortschritt
              </th>
              <th scope="col" className="min-w-28 px-4 py-4 text-right font-medium">
                Noch offen
              </th>
              {showRates && (
                <th scope="col" className="min-w-48 px-4 py-4 text-right font-medium">
                  Kundenrate
                </th>
              )}
              <th scope="col" className="w-28 px-4 py-4">
                <span className="sr-only">Produktdetails</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.name}>
                <tr className="border-y bg-muted/30">
                  <th colSpan={cols} scope="colgroup" className="px-5 py-3 text-left text-sm font-semibold">
                    {group.name}
                    <span className="ml-2 font-normal text-muted-foreground">{group.items.length}</span>
                  </th>
                </tr>
                {group.items.map((item) => {
                  const expanded = selected === String(item.productId);
                  const reached = item.targetQty > 0 && item.remainingToTarget <= 0;
                  return (
                    <Fragment key={item.productId}>
                      <tr
                        className={cn(
                          "border-b transition-colors hover:bg-muted/25",
                          expanded && "bg-muted/30"
                        )}
                      >
                        <th scope="row" className="px-5 py-4 text-left font-medium">
                          <span className="inline-flex items-center gap-2">
                            {item.name}
                            {item.isComputed && <ComputedHint />}
                          </span>
                        </th>
                        {showDays &&
                          days.map((d) => (
                            <td
                              key={d.date}
                              className={cn("px-2 py-4 text-right", d.isToday && "bg-primary/5 font-medium")}
                            >
                              {d.isFuture ? "–" : formatNumber(item.dayQuantities[d.index] ?? 0)}
                            </td>
                          ))}
                        <td className="px-4 py-4 text-right">
                          <span className="font-semibold">{formatNumber(item.sumQty)}</span>
                          <span className="text-muted-foreground">
                            {item.targetQty > 0 ? " / " + formatNumber(item.targetQty) : " / –"}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          {item.targetQty > 0 ? (
                            <div className="flex items-center gap-3">
                              <GoalProgress
                                pct={item.pctTarget}
                                className="min-w-16 flex-1"
                                label={item.name + ": Zielerreichung"}
                              />
                              <span className="w-12 text-right text-xs">{formatPercent(item.pctTarget)}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Kein Ziel</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right">
                          {item.targetQty <= 0 ? (
                            "–"
                          ) : reached ? (
                            <span className="inline-flex items-center gap-1 text-success">
                              <CircleCheckIcon className="size-4" />
                              Erreicht
                            </span>
                          ) : (
                            <span className="font-semibold">{formatNumber(item.remainingToTarget)}</span>
                          )}
                        </td>
                        {showRates && (
                          <td className="px-4 py-4 text-right">
                            <CustomerRate item={item} compact />
                          </td>
                        )}
                        <td className="px-4 py-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggle(item.productId)}
                            aria-expanded={expanded}
                            aria-controls={expanded ? id + "-desktop-" + item.productId : undefined}
                            aria-label={"Details zu " + item.name}
                          >
                            <span>Details</span>
                            <ChevronDownIcon className={cn(expanded && "rotate-180")} />
                          </Button>
                        </td>
                      </tr>
                      {expanded && (
                        <tr id={id + "-desktop-" + item.productId} className="border-b bg-muted/25">
                          <td colSpan={cols}>
                            <ProductDetails item={item} days={days} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-6 md:hidden">
        {groups.map((group) => (
          <section key={group.name} className="space-y-3">
            <h3 className="text-sm font-semibold">
              {group.name}
              <span className="ml-2 text-muted-foreground">{group.items.length}</span>
            </h3>
            <div className="divide-y rounded-xl border bg-card">
              {group.items.map((item) => {
                const expanded = selected === String(item.productId);
                return (
                  <div key={item.productId}>
                    <button
                      type="button"
                      onClick={() => toggle(item.productId)}
                      aria-expanded={expanded}
                      aria-controls={expanded ? id + "-mobile-" + item.productId : undefined}
                      className="block w-full space-y-3 p-4 text-left"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-semibold">{item.name}</span>
                        <ChevronDownIcon className={cn("mt-1 size-4 shrink-0", expanded && "rotate-180")} />
                      </span>
                      <span className="flex justify-between gap-3 text-sm">
                        <span>
                          {formatNumber(item.sumQty)}
                          {item.targetQty > 0 ? " / " + formatNumber(item.targetQty) : " · kein Ziel"}
                        </span>
                        <span className="font-medium">
                          {item.targetQty > 0
                            ? item.remainingToTarget > 0
                              ? "Noch " + formatNumber(item.remainingToTarget)
                              : "Ziel erreicht"
                            : ""}
                        </span>
                      </span>
                    </button>
                    <div className="px-4 pb-4">
                      <GoalProgress pct={item.pctTarget} showValue label={item.name + ": Zielerreichung"} />
                    </div>
                    {expanded && (
                      <div id={id + "-mobile-" + item.productId} className="border-t bg-muted/25">
                        <ProductDetails item={item} days={days} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
