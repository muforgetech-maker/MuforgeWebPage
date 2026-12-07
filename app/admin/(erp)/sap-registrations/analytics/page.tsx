import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { PageHeader, StatTile, TableCard } from "@/components/erp/ui";
import { requireRole } from "@/lib/erp/auth";
import { readSapFilters, sapAnalytics } from "@/lib/erp/data/sap-registrations";
import { formatDate } from "@/lib/erp/dates";

// Renders per request behind the login; see the ERP layout.
export const instant = false;

export const metadata: Metadata = { title: "SAP Registration Analytics" };

export default async function SapAnalyticsPage({ searchParams }: PageProps<"/admin/sap-registrations/analytics">) {
  await requireRole("admin");
  const { from, to } = readSapFilters(await searchParams);
  const data = await sapAnalytics(from, to);
  const enrolled = data.statuses.find((row) => row.label === "Enrolled")?.count ?? 0;
  const topSource = data.sources[0];
  const range =
    from && to
      ? `${formatDate(from)} to ${formatDate(to)}`
      : from
        ? `since ${formatDate(from)}`
        : to
          ? `up to ${formatDate(to)}`
          : "all time";

  return (
    <>
      <PageHeader
        title="Registration analytics"
        description={`Where SAP applicants come from and who they are, ${range}.`}
        back={{ href: "/admin/sap-registrations", label: "SAP Registrations" }}
      />

      <Form action="/admin/sap-registrations/analytics" className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="analytics-from" className="erp-label">From</label>
          <input id="analytics-from" name="from" type="date" defaultValue={from} className="erp-control" />
        </div>
        <div>
          <label htmlFor="analytics-to" className="erp-label">To</label>
          <input id="analytics-to" name="to" type="date" defaultValue={to} className="erp-control" />
        </div>
        <button type="submit" className="erp-button-secondary">Apply</button>
        {(from || to) && (
          <Link href="/admin/sap-registrations/analytics" className="pb-2 text-sm text-text-muted hover:text-text">
            All time
          </Link>
        )}
      </Form>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatTile label="Registrations" value={data.total} />
        <StatTile
          label="Enrolled"
          value={enrolled}
          detail={data.total ? `${Math.round((enrolled / data.total) * 100)}% of registrations` : undefined}
          tone={enrolled ? "steel" : "default"}
        />
        <StatTile
          label="Top source"
          value={topSource && topSource.count ? topSource.label : "—"}
          detail={topSource && topSource.count ? `${topSource.count} registrations` : "No registrations yet"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Breakdown title="How applicants heard about MuForge" rows={data.sources} total={data.total} />
        <div className="grid gap-6">
          <Breakdown title="Programme" rows={data.courses} total={data.total} />
          <Breakdown title="Applicant type" rows={data.categories} total={data.total} />
        </div>
        <Breakdown title="Follow-up status" rows={data.statuses} total={data.total} />
      </div>
    </>
  );
}

function Breakdown({
  title,
  rows,
  total,
}: {
  title: string;
  rows: { label: string; count: number }[];
  total: number;
}) {
  const top = Math.max(1, ...rows.map((row) => row.count));
  return (
    <TableCard title={title}>
      {total === 0 ? (
        <p className="px-4 py-6 text-sm text-text-muted">No registrations in this period.</p>
      ) : (
        <ul className="grid gap-3 px-4 py-4">
          {rows.map((row) => (
            <li key={row.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-text">{row.label}</span>
                <span className="shrink-0 tabular-nums text-text-muted">
                  {row.count}
                  <span className="ml-2 inline-block w-10 text-right text-xs">
                    {Math.round((row.count / total) * 100)}%
                  </span>
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-surface-2" aria-hidden="true">
                {row.count > 0 && (
                  <div
                    className="h-2 rounded-full bg-viz-in"
                    style={{ width: `${Math.max(2, (row.count / top) * 100)}%` }}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </TableCard>
  );
}
