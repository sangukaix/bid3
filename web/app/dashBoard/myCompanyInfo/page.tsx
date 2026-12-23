import CompanyProfile from "@/components/companyForm/CompanyProfile"; // 회사 정보 조회와 요약 컴포넌트

export default function MyCompanyInfoPage() { // /dashBoard/myCompanyInfo 주소에서 보이는 회사 정보 페이지
  return (
    <section className="mx-auto w-full min-w-0 max-w-5xl">
      <CompanyProfile /> {/* 저장 정보가 있으면 요약, 없으면 입력 폼 표시 */}
    </section>
  );
}
