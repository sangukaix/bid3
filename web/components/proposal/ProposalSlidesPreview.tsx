"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "@/lib/api";

export function ProposalPageList({ pageCount, selectedPage, onSelect }: {
  pageCount: number; selectedPage: number; onSelect: (page: number) => void;
}) {
  return Array.from({ length: pageCount }, (_, index) => {
    const page = index + 1;
    return (
      <button
        aria-label={`${page}페이지 보기`}
        aria-current={selectedPage === page ? "page" : undefined}
        className={`mx-auto mb-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded text-xs ${
          selectedPage === page
            ? "bg-blue-600 font-semibold text-white"
            : "text-slate-500 hover:bg-slate-200"
        }`}
        key={page}
        onClick={() => onSelect(page)}
        type="button"
      >
        {page}
      </button>
    );
  });
}

function SlidePage({ bidNtceNo, page }: { bidNtceNo: string; page: number }) {
  const element = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const target = element.current;
    if (!target) return;
    const controller = new AbortController();
    let objectUrl = "";
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      async function load() {
        try {
          const token = localStorage.getItem("auth_token");
          if (!token) throw new Error("로그인 후 확인해 주세요.");
          const response = await fetch(
            `${API_BASE_URL}/api/bids/${encodeURIComponent(bidNtceNo)}/proposal/preview/pages/${page}/`,
            { headers: { Authorization: `Token ${token}` }, signal: controller.signal },
          );
          if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
            const data = await response.json().catch(() => null);
            throw new Error(data?.error || "페이지를 불러오지 못했습니다. PDF 저장으로 확인해 주세요.");
          }
          const blob = await response.blob();
          if (controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        } catch (requestError) {
          if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : "미리보기 오류");
        }
      }
      void load();
    }, { root: target.closest("[data-proposal-scroll]"), rootMargin: "300px" });
    observer.observe(target);
    return () => {
      observer.disconnect();
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bidNtceNo, page, retry]);

  return (
    <div className="mb-4 scroll-mt-2" data-page={page} ref={element}>
      <p className="mb-1 text-xs text-slate-500">{page}페이지</p>
      {url ? (
        <Image alt={`제안서 ${page}페이지`} className="h-auto w-full rounded border border-slate-200 bg-white" height={810} src={url} unoptimized width={1440} />
      ) : (
        <div className="flex aspect-video items-center justify-center rounded border border-slate-200 bg-white px-4 text-center text-xs text-slate-500">
          {error ? (
            <div>
              <p role="alert">{error}</p>
              <button type="button" className="mt-2 font-semibold text-blue-700 underline"
                onClick={() => { setError(""); setRetry(value => value + 1); }}>다시 불러오기</button>
            </div>
          ) : "페이지를 불러오는 중입니다."}
        </div>
      )}
    </div>
  );
}

export default function ProposalSlidesPreview({ bidNtceNo, slideCount, selectedPage, onVisiblePageChange }: {
  bidNtceNo: string; slideCount: number; selectedPage: number; onVisiblePageChange: (page: number) => void;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const visiblePage = useRef(0);
  useEffect(() => {
    const container = scroll.current;
    const target = container?.querySelector<HTMLElement>(`[data-page="${selectedPage}"]`);
    if (container && target && visiblePage.current !== selectedPage) {
      container.scrollTo({ top: target.offsetTop - 8, behavior: "auto" });
    }
  }, [selectedPage]);

  function updateVisiblePage() {
    const container = scroll.current;
    if (!container) return;
    const viewport = container.getBoundingClientRect();
    let page = 0;
    let largest = 0;
    for (const child of container.querySelectorAll<HTMLElement>("[data-page]")) {
      const bounds = child.getBoundingClientRect();
      const height = Math.max(0, Math.min(bounds.bottom, viewport.bottom) - Math.max(bounds.top, viewport.top));
      if (height > largest) {
        largest = height;
        page = Number(child.dataset.page);
      }
    }
    if (page && page !== visiblePage.current) {
      visiblePage.current = page;
      onVisiblePageChange(page);
    }
  }

  return (
    <div aria-label="제안서 슬라이드 미리보기" className="relative h-full min-h-0 overflow-y-auto bg-slate-100 p-2" data-proposal-scroll onScroll={updateVisiblePage} ref={scroll}>
      {Array.from({ length: Math.max(slideCount, 1) }, (_, i) => (
        <SlidePage bidNtceNo={bidNtceNo} key={i + 1} page={i + 1} />
      ))}
    </div>
  );
}
