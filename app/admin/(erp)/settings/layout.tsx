import { Suspense } from "react";
import { PageHeader } from "@/components/erp/ui";
import { requireUser } from "@/lib/erp/auth";
import { SettingsTabs } from "./settings-tabs";

export default function SettingsLayout({ children }: LayoutProps<"/admin/settings">) {
  return (
    <div className="max-w-4xl">
      {/* Accountants and SAP trainers reach only their password page here; see requireRole. */}
      <Suspense fallback={<div className="mb-6 h-[7.25rem]" aria-hidden="true" />}>
        <SettingsHeader />
      </Suspense>
      {children}
    </div>
  );
}

async function SettingsHeader() {
  const { role } = await requireUser();
  return (
    <>
      <PageHeader
        title={role === "admin" ? "Settings" : "My account"}
        description={
          role === "admin"
            ? "Your company profile, invoice defaults, people and data."
            : "Change the password you sign in with."
        }
      />
      <SettingsTabs role={role} />
    </>
  );
}
