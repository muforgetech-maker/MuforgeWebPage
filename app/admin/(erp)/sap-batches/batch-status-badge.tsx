import { Badge } from "@/components/erp/ui";
import type { BatchStatus } from "@/lib/sap/batches";

/** Open batches invite attention; finished ones recede. */
export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const tone = status === "Open" ? "ember" : status === "Running" ? "steel" : "muted";
  return <Badge tone={tone}>{status}</Badge>;
}
