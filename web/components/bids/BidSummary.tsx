import type { BidSummaryData } from "@/types/bid";

type BidSummaryProps = {
  summary?: BidSummaryData;
};

export default function BidSummary({ summary }: BidSummaryProps) {
  const summaryItems = [
    { label: "전체 공고", count: summary?.total },
    { label: "물품", count: summary?.goods },
    { label: "용역", count: summary?.services },
    { label: "공사", count: summary?.construction },
  ];

  return (
    <section aria-label="검색 조건에 해당하는 입찰공고 요약">
      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {summaryItems.map((item, index) => (
          <div className={`rounded-lg border px-3.5 py-3 sm:px-4 ${index === 0 ? "border-blue-900 bg-blue-950 text-white" : "app-panel text-slate-900"}`} key={item.label}>
            <dt className={`text-xs font-medium ${index === 0 ? "text-blue-100" : "text-slate-600"}`}>{item.label}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">{item.count?.toLocaleString("ko-KR") ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
