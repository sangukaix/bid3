import type { CompanyProfileData } from "@/types/company";

export default function CompanyProfileProgress({ profile }: { profile?: CompanyProfileData }) {
  const fields = [
    { label: "회사명", complete: Boolean(profile?.company_name.trim()) },
    { label: "사업자등록번호", complete: Boolean(profile?.business_registration_number.trim()) },
    { label: "대표자", complete: Boolean(profile?.representative_name.trim()) },
    { label: "회사 소재지", complete: Boolean(profile?.address.trim()) },
    { label: "연락처", complete: Boolean(profile?.phone.trim() || profile?.email.trim()) },
    { label: "홈페이지", complete: Boolean(profile?.website_url_1.trim() || profile?.website_url_2.trim()) },
    { label: "사업 분야", complete: Boolean(profile?.industry.trim()) },
    { label: "회사 구분", complete: Boolean(profile?.company_type.trim()) },
    { label: "직원 수", complete: typeof profile?.employee_count === "number" },
    { label: "주요 사업", complete: Boolean(profile?.main_business.trim()) },
    { label: "보유 역량", complete: Boolean(profile?.capabilities.trim()) },
    { label: "면허·인증", complete: Boolean(profile?.licenses.replaceAll("|", "").trim()) },
    { label: "수행 실적", complete: Boolean(profile?.past_performance.replaceAll("|", "").trim()) },
  ];
  const missing = fields.filter(({ complete }) => !complete);
  const completed = fields.length - missing.length;
  const percent = Math.round(completed / fields.length * 100);

  return (
    <section className="app-panel rounded-xl border px-5 py-5 sm:px-6" aria-labelledby="company-progress-title">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id="company-progress-title" className="text-base font-bold text-slate-950">프로필 완성도</h2>
          <p className="mt-1 text-sm text-slate-600">저장된 주요 항목 {completed} / {fields.length}개</p>
        </div>
        <p aria-hidden="true" className="shrink-0 text-3xl font-bold tabular-nums text-blue-800">{percent}%</p>
      </div>
      <progress
        aria-labelledby="company-progress-title"
        aria-valuetext={`${fields.length}개 중 ${completed}개 입력, ${percent}%`}
        className="mt-4 block h-2.5 w-full appearance-none overflow-hidden rounded-full bg-blue-100 [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-blue-700 [&::-webkit-progress-bar]:bg-blue-100 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-blue-700"
        max={fields.length}
        value={completed}
      />
      {missing.length > 0 && (
        <details className="mt-3 text-sm text-slate-600">
          <summary className="w-fit cursor-pointer rounded-sm font-medium text-blue-800">미입력 항목 {missing.length}개</summary>
          <ul className="mt-2 flex flex-wrap gap-2">
            {missing.map(({ label }) => (
              <li key={label} className="rounded-md bg-slate-100 px-2.5 py-1 text-xs">{label}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
