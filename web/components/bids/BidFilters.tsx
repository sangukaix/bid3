"use client"; // 회사 검색 조건과 버튼 상태를 브라우저에서 관리

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import LoginLink from "@/components/auth/LoginLink";
import BusinessTypeDropdown from "@/components/ui/BusinessTypeDropdown";
import RegionDropdown from "@/components/ui/RegionDropdown";
import { parseRegions } from "@/components/ui/RegionSelector";
import { API_BASE_URL } from "@/lib/api";
import { getBidSyncState, startBidSync, subscribeBidSync } from "@/lib/bidSync";
import { getCompanyKeywords, parseKeywordText } from "@/lib/companyKeywords";
import type { BidSearchParams } from "@/types/bid";
import type { CompanyProfileData } from "@/types/company";

type BidFiltersProps = {
  filters: BidSearchParams;
  lastUpdatedAt: string;
};

export default function BidFilters({ filters, lastUpdatedAt }: BidFiltersProps) {
  const router = useRouter();
  const [query, setQuery] = useState(filters.q ?? "");
  const [businessType, setBusinessType] = useState(filters.business_type ?? "");
  const [deadlineDays, setDeadlineDays] = useState(filters.deadline_days ?? "");
  const [contractMethod, setContractMethod] = useState(filters.contract_method ?? "");
  const [keywords, setKeywords] = useState(() => parseKeywordText(filters.keywords));
  const [regions, setRegions] = useState(() => parseRegions(filters.regions ?? ""));
  const [savedKeywords, setSavedKeywords] = useState<string[]>([]); // 회사 정보에 저장된 원래 키워드
  const [savedRegions, setSavedRegions] = useState<string[]>([]); // 회사 정보에 저장된 원래 희망지역
  const [savedBusinessType, setSavedBusinessType] = useState(""); // 회사 정보에 저장된 공고 유형
  const [keywordInput, setKeywordInput] = useState("");
  const [syncState, setSyncState] = useState(getBidSyncState); // 페이지를 이동해도 유지되는 나라장터 업데이트 상태
  const [syncAuthError, setSyncAuthError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("auth_token");
    if (!token) return;
    const controller = new AbortController();

    async function loadCompanyConditions() {
      const response = await fetch(`${API_BASE_URL}/api/company-profile/`, {
        headers: { Authorization: `Token ${token}` },
        signal: controller.signal,
      });
      if (!response.ok) return;

      const data = (await response.json()) as { profile: CompanyProfileData | null };
      if (!data.profile || controller.signal.aborted) return;

      const companyKeywords = getCompanyKeywords(data.profile);
      const companyRegions = parseRegions(data.profile.preferred_region);
      const companyBusinessType = {
        service: "용역",
        goods: "물품",
        construction: "공사",
      }[data.profile.preferred_bid_type] ?? "";
      setSavedKeywords(companyKeywords);
      setSavedRegions(companyRegions);
      setSavedBusinessType(companyBusinessType);
    }

    void loadCompanyConditions().catch(() => {
      // 회사 조건을 가져오지 못해도 공고 검색은 가능합니다.
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let previousStatus = getBidSyncState().status;

    return subscribeBidSync((nextState) => {
      setSyncState(nextState);
      if (previousStatus === "syncing" && nextState.status === "success") {
        router.refresh();
      }
      previousStatus = nextState.status;
    });
  }, [router]);

  function addKeyword() {
    const keyword = keywordInput.trim();
    if (keyword && !keywords.includes(keyword)) setKeywords([...keywords, keyword]);
    setKeywordInput("");
  }

  function addRegion(region: string) {
    if (region === "__all__") {
      setRegions([]); // 전체 지역을 선택하면 기존 지역 조건을 모두 제거
      return;
    }

    if (region && !regions.includes(region)) {
      setRegions([...regions, region]); // 지역을 고르는 즉시 현재 검색 조건에 추가
    }
  }

  function loadSavedKeywords() {
    setQuery("");
    setKeywords(savedKeywords); // 회사 정보의 키워드를 현재 검색 조건에 복사
  }

  function loadSavedRegions() {
    setQuery("");
    setRegions(savedRegions); // 회사 정보의 희망지역을 현재 검색 조건에 복사
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();

    if (query.trim()) {
      setKeywords([]);
      setRegions([]);
      params.set("q", query.trim());
      params.set("keywords", "");
      params.set("regions", ""); // 공고명을 입력하면 회사 조건을 제외하고 제목만 검색
    } else {
      params.set("keywords", keywords.join(","));
      params.set("regions", regions.join(","));
    }
    if (businessType) params.set("business_type", businessType);
    if (filters.deadline_sort) params.set("deadline_sort", filters.deadline_sort);
    if (filters.notice_sort) params.set("notice_sort", filters.notice_sort);
    if (contractMethod) params.set("contract_method", contractMethod);
    if (deadlineDays) params.set("deadline_days", deadlineDays);
    if (filters.deadline_status) params.set("deadline_status", filters.deadline_status);
    if (filters.region) params.set("region", filters.region);

    router.push(`/dashBoard/bidList${params.size ? `?${params}` : ""}`);
  }

  function resetFilters() {
    setQuery("");
    setBusinessType("");
    setDeadlineDays("");
    setContractMethod("");
    setKeywords([]);
    setRegions([]);
    setKeywordInput("");
    setSyncAuthError("");

    router.push("/dashBoard/bidList");
  }

  function applyCompanyConditions() {
    const params = new URLSearchParams({
      keywords: savedKeywords.join(","),
      regions: savedRegions.join(","),
    });
    if (savedBusinessType) params.set("business_type", savedBusinessType);

    router.push(`/dashBoard/bidList?${params}`);
  }

  function refreshBidNotices() {
    const token = localStorage.getItem("auth_token");
    if (!token) {
      setSyncAuthError("로그인 후 공고를 업데이트할 수 있습니다.");
      return;
    }

    setSyncAuthError("");
    void startBidSync(token);
  }

  const isSyncing = syncState.status === "syncing";
  const syncError = syncAuthError || syncState.message;

  return (
    <form className="app-panel relative z-20 rounded-xl border p-4 sm:p-5" onSubmit={handleSubmit}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-950">공고 검색</h2>
        <div className="flex items-center gap-1.5">
          <p className="text-xs text-slate-500">나라장터 · {lastUpdatedAt}</p>
          <button
            aria-label="나라장터 공고 새로고침"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-base text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600 disabled:text-slate-300"
            disabled={isSyncing}
            onClick={refreshBidNotices}
            title="나라장터에서 최신 공고 불러오기"
            type="button"
          >
            <span className={isSyncing ? "animate-spin" : ""}>↻</span>
          </button>
        </div>
      </div>

      {syncError && <p className="mt-2 text-xs text-red-600" role="status">{syncError}{syncAuthError && <> <LoginLink className="font-semibold underline" /></>}</p>}

      <div className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
          <input
            aria-label="공고명, 공고번호 또는 기관명 검색"
            className="h-10 w-full min-w-0 rounded-md border border-slate-300 bg-slate-50 px-3 text-sm outline-none focus:border-blue-500"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="공고명, 공고번호, 기관명"
            type="search"
            value={query}
          />
          <BusinessTypeDropdown onChange={setBusinessType} value={businessType} />
          <button className="h-10 rounded-md bg-primary px-5 text-sm font-semibold text-white hover:bg-blue-700" type="submit">검색</button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            마감일
            <select className="rounded-md border border-line bg-white px-2 py-1.5 text-slate-800" value={deadlineDays} onChange={(event) => setDeadlineDays(event.target.value)}>
              <option value="">전체</option>
              <option value="0">오늘</option>
              <option value="3">3일 이내</option>
              <option value="7">7일 이내</option>
              <option value="30">30일 이내</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            계약방법
            <select className="rounded-md border border-line bg-white px-2 py-1.5 text-slate-800" value={contractMethod} onChange={(event) => setContractMethod(event.target.value)}>
              <option value="">전체</option>
              <option value="일반경쟁">일반경쟁</option>
              <option value="제한경쟁">제한경쟁</option>
              <option value="수의계약">수의계약</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-4 sm:ml-auto">
          <button className="text-xs font-semibold text-blue-800 hover:underline disabled:text-slate-400 disabled:no-underline" disabled={!savedKeywords.length && !savedRegions.length && !savedBusinessType} onClick={applyCompanyConditions} type="button">
            회사 조건 적용
          </button>
          <button className="text-xs font-semibold text-slate-600 hover:underline" onClick={resetFilters} type="button">검색 조건 초기화</button>
          </div>
        </div>
        <details open={Boolean(filters.keywords || filters.regions)}>
          <summary className="w-fit cursor-pointer rounded-sm text-sm font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-primary">키워드·지역 추가 조건</summary>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="min-w-0">
            <button className="mb-2 cursor-pointer text-xs font-semibold text-slate-500 transition-colors hover:text-slate-950 disabled:text-slate-300" disabled={savedKeywords.length === 0} onClick={loadSavedKeywords} type="button">
              저장된 키워드 불러오기
            </button>
            <div className="flex min-h-10 min-w-0 flex-wrap items-center gap-1.5 rounded-md border border-slate-300 px-2 py-1 focus-within:border-blue-500">
              {keywords.map((keyword) => (
                <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-blue-50 px-2 text-xs font-semibold text-blue-700" key={keyword}>
                  {keyword}
                  <button aria-label={`${keyword} 키워드 삭제`} className="cursor-pointer" onClick={() => setKeywords(keywords.filter((item) => item !== keyword))} type="button">×</button>
                </span>
              ))}
              <input
                className="ml-auto h-8 w-28 shrink-0 border-0 px-1 text-right text-sm outline-none"
                onChange={(event) => setKeywordInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addKeyword();
                  }
                }}
                placeholder="키워드 추가"
                value={keywordInput}
              />
              <button aria-label="검색 키워드 추가" className="h-7 w-7 shrink-0 cursor-pointer rounded-md text-lg text-slate-500 transition-colors hover:bg-slate-100" disabled={!keywordInput.trim()} onClick={addKeyword} title="검색 키워드 추가" type="button">+</button>
            </div>
          </div>

          <div className="min-w-0">
            <button className="mb-2 cursor-pointer text-xs font-semibold text-slate-500 transition-colors hover:text-slate-950 disabled:text-slate-300" disabled={savedRegions.length === 0} onClick={loadSavedRegions} type="button">
              저장된 희망지역 불러오기
            </button>
            <div className="flex min-h-10 min-w-0 flex-wrap items-center gap-1.5 rounded-md border border-slate-300 px-2 py-1 focus-within:border-blue-500">
              {regions.length === 0 && (
                <span className="inline-flex h-7 shrink-0 items-center rounded-md bg-slate-100 px-2 text-xs font-semibold text-slate-700">
                  전체 지역
                </span>
              )}
              {regions.map((region) => (
                  <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-slate-100 px-2 text-xs font-semibold text-slate-700" key={region}>
                  {region}
                  <button aria-label={`${region} 지역 삭제`} className="cursor-pointer" onClick={() => setRegions(regions.filter((item) => item !== region))} type="button">×</button>
                </span>
              ))}
              <div className="ml-auto min-w-24 shrink-0">
                <RegionDropdown onSelect={addRegion} regions={regions} />
              </div>
            </div>
          </div>
          </div>
        </details>
      </div>

    </form>
  );
}
