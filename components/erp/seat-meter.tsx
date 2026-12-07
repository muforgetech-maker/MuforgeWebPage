/**
 * Seats filled against a batch's capacity: a bar on a track of the same hue,
 * with the figure beside it in text, so the number never rests on colour.
 * A full batch says "Full" in words as well. Server-safe.
 */
export function SeatMeter({
  filled,
  capacity,
  label,
  size = "sm",
}: {
  filled: number;
  capacity: number;
  /** What the bar measures, for screen readers: usually the batch name. */
  label: string;
  size?: "sm" | "lg";
}) {
  const share = capacity > 0 ? Math.min(filled / capacity, 1) : 0;
  const full = capacity > 0 && filled >= capacity;
  const left = Math.max(capacity - filled, 0);

  return (
    <div className={size === "lg" ? "grid gap-2" : "grid gap-1"}>
      <div
        role="meter"
        aria-label={`${label}: seats filled`}
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-valuenow={Math.min(filled, capacity)}
        aria-valuetext={`${filled} of ${capacity} seats filled`}
        className={`w-full overflow-hidden rounded-full bg-steel-wash ${size === "lg" ? "h-3" : "h-2"}`}
      >
        <div
          className="h-full rounded-full bg-steel transition-[width] duration-300"
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <p className={`flex items-baseline justify-between gap-2 ${size === "lg" ? "text-sm" : "text-xs"}`}>
        <span className="font-medium text-text">
          {filled} / {capacity} <span className="font-normal text-text-muted">seats</span>
        </span>
        <span className={full ? "font-semibold text-text" : "text-text-muted"}>
          {full ? "Full" : `${left} left`}
        </span>
      </p>
    </div>
  );
}
