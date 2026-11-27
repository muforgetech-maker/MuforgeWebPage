import { Badge } from "@/components/erp/ui";
import type { EnrollmentStatus } from "@/lib/sap/registration";

/** New registrations stand out; finished ones (either way) recede. */
export function StatusBadge({ status }: { status: EnrollmentStatus }) {
  const tone =
    status === "New Registration"
      ? "ember"
      : status === "Enrolled"
        ? "steel"
        : status === "Not Interested"
          ? "muted"
          : "neutral";
  return <Badge tone={tone}>{status}</Badge>;
}
