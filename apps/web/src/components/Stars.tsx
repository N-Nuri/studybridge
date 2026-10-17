import { RatingSummary } from "@/lib/types";

export function Stars({ value }: { value: number }) {
  const filled = Math.round(value);
  return (
    <span className="text-amber-500" role="img" aria-label={`${value} trên 5 sao`}>
      {"★".repeat(filled)}
      <span className="text-slate-300">{"★".repeat(5 - filled)}</span>
    </span>
  );
}

export function RatingBadge({ summary }: { summary: RatingSummary }) {
  if (summary.average === null) {
    return <span className="text-xs text-slate-400">Chưa có đánh giá</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <Stars value={summary.average} />
      <span className="font-medium text-slate-700">{summary.average.toString().replace(".", ",")}</span>
      <span className="text-xs text-slate-400">({summary.count})</span>
    </span>
  );
}
