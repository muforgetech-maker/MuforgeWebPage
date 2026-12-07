import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChartColumn, Download, GraduationCap, Search } from "lucide-react";
import { EmptyState, PageHeader, StatTile, TableCard } from "@/components/erp/ui";
import { requireRole } from "@/lib/erp/auth";
import {
  listSapApplicants,
  readSapFilters,
  SAP_LIST_LIMIT,
  sapFiltersQuery,
  sapMetrics,
} from "@/lib/erp/data/sap-registrations";
import { formatTimestamp } from "@/lib/erp/dates";
import {
  applicantCategories,
  enrollmentStatuses,
  marketingSources,
  sapCourses,
  sapKnowledgeLevels,
} from "@/lib/sap/registration";
import { StatusBadge } from "./status-badge";

// Renders per request behind the login; see the ERP layout.
export const instant = false;

export const metadata: Metadata = { title: "SAP Registrations" };

export default async function SapRegistrationsPage({ searchParams }: PageProps<"/admin/sap-registrations">) {
  const user = await requireRole("admin", "sap_teacher");
  const filters = readSapFilters(await searchParams);
  const [rows, metrics] = await Promise.all([listSapApplicants(filters), sapMetrics()]);
  const truncated = rows.length > SAP_LIST_LIMIT;
  const applicants = truncated ? rows.slice(0, SAP_LIST_LIMIT) : rows;
  const filtering = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHeader
        title="SAP Registrations"
        description={
          <>
            Applicants from the{" "}
            <Link href="/sap-training/register" className="erp-link" target="_blank">
              public registration form
            </Link>
            , and where each one is in follow-up.
          </>
        }
        actions={
          // Analytics and the CSV export are for administrators only.
          user.role === "admin" && (
            <>
              <Link href="/admin/sap-registrations/analytics" className="erp-button-secondary">
                <ChartColumn size={16} aria-hidden="true" />
                Analytics
              </Link>
              <a href={`/admin/export/sap-registrations${sapFiltersQuery(filters)}`} className="erp-button">
                <Download size={16} aria-hidden="true" />
                Export CSV
              </a>
            </>
          )
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Total registrations" value={metrics.total} />
        <StatTile
          label="Awaiting first contact"
          value={metrics.awaiting}
          detail={metrics.awaiting ? "Status is New Registration" : "Everyone has been contacted"}
        />
        <StatTile label="Enrolled" value={metrics.enrolled} tone={metrics.enrolled ? "steel" : "default"} />
        <StatTile
          label="By programme"
          value={`${metrics.fico} / ${metrics.mm}`}
          detail={`FICO / MM · ${metrics.both} both · ${metrics.guidance} need guidance`}
        />
      </div>

      <Form action="/admin/sap-registrations" className="erp-card mt-6 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <label htmlFor="sap-search" className="sr-only">
            Search registrations
          </label>
          <input
            id="sap-search"
            name="q"
            type="search"
            defaultValue={filters.query}
            placeholder="Search name, email, phone or registration no."
            className="erp-control pl-9"
          />
        </div>
        <FilterSelect name="status" label="Status" value={filters.status} all="All statuses" options={enrollmentStatuses} />
        <FilterSelect name="course" label="Programme" value={filters.course} all="All programmes" options={sapCourses} />
        <FilterSelect name="category" label="Applicant type" value={filters.category} all="All applicant types" options={applicantCategories} />
        <FilterSelect name="knowledge" label="SAP experience" value={filters.knowledge} all="All experience levels" options={sapKnowledgeLevels} />
        <FilterSelect name="source" label="Source" value={filters.source} all="All sources" options={marketingSources} />
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="sap-from">Registered from</label>
          <input id="sap-from" name="from" type="date" defaultValue={filters.from} className="erp-control" title="Registered from" />
          <label className="sr-only" htmlFor="sap-to">Registered to</label>
          <input id="sap-to" name="to" type="date" defaultValue={filters.to} className="erp-control" title="Registered to" />
        </div>
        <div className="flex items-center gap-2 sm:col-span-2 xl:col-span-4">
          <button type="submit" className="erp-button-secondary">
            Apply filters
          </button>
          {filtering && (
            <Link href="/admin/sap-registrations" className="text-sm text-text-muted hover:text-text">
              Clear
            </Link>
          )}
          <p className="ml-auto text-sm text-text-muted">
            {truncated
              ? `Showing the newest ${SAP_LIST_LIMIT}. Narrow the filters, or export to see all.`
              : `${applicants.length} ${applicants.length === 1 ? "registration" : "registrations"}`}
          </p>
        </div>
      </Form>

      <div className="mt-4">
        <TableCard>
          {applicants.length === 0 ? (
            <EmptyState
              icon={<GraduationCap size={20} aria-hidden="true" />}
              title={filtering ? "No registrations match these filters" : "No registrations yet"}
              description={
                filtering
                  ? "Try a different search or clear the filters."
                  : "When someone registers at /sap-training/register, they appear here."
              }
            />
          ) : (
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Registration</th>
                  <th>Applicant</th>
                  <th>Programme</th>
                  <th>Type</th>
                  <th>SAP experience</th>
                  <th>Source</th>
                  <th>Batch</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {applicants.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap">
                      <Link href={`/admin/sap-registrations/${row.id}`} className="erp-link font-mono text-xs">
                        {row.registrationNumber}
                      </Link>
                      <p className="mt-0.5 text-xs text-text-muted">{formatTimestamp(row.createdAt)}</p>
                    </td>
                    <td>
                      <Link href={`/admin/sap-registrations/${row.id}`} className="font-medium text-text hover:text-ember">
                        {row.fullName}
                      </Link>
                      <p className="mt-0.5 text-xs text-text-muted">
                        {row.email} · <span className="font-mono">{row.phone}</span>
                      </p>
                    </td>
                    <td className="text-text-muted">{row.courseSelection}</td>
                    <td className="text-text-muted">{row.applicantCategory}</td>
                    <td className="text-text-muted">{row.sapKnowledge}</td>
                    <td className="text-text-muted">{row.marketingSource}</td>
                    <td className="text-text-muted">{row.batchName ?? "—"}</td>
                    <td>
                      <StatusBadge status={row.enrollmentStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableCard>
      </div>
    </>
  );
}

function FilterSelect({
  name,
  label,
  value,
  all,
  options,
}: {
  name: string;
  label: string;
  value: string;
  all: string;
  options: readonly string[];
}) {
  return (
    <div>
      <label htmlFor={`sap-filter-${name}`} className="sr-only">
        {label}
      </label>
      <select id={`sap-filter-${name}`} name={name} defaultValue={value} className="erp-control">
        <option value="">{all}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}
