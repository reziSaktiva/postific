import { CountText } from "./CountText";

/**
 * Total kunjungan di kanan page-head (T-074, LOCKED 2026-10-26; `.sp-visits`
 * memakai gaya `.stat-num`/`.stat-label`). Nol data: `0` + petunjuk
 * "No visits yet. Share your page URL.".
 */
export function VisitsStat({ viewCount }: { viewCount: number }) {
  return (
    <section
      aria-label="Total public page visits"
      className="flex min-w-0 flex-col items-end text-right"
    >
      <CountText
        value={viewCount}
        unit="visits"
        className="font-heading text-2xl font-semibold tracking-tight"
      />
      <span className="text-sm text-muted-foreground">
        Total visits since published
      </span>
      {viewCount === 0 ? (
        <span className="mt-0.5 max-w-56 text-sm text-muted-foreground">
          No visits yet. Share your page URL.
        </span>
      ) : null}
    </section>
  );
}
