"use client"; // 제안서 미리보기와 AI비서를 전체 화면에 함께 표시

import type { ReactNode } from "react";
import { useEffect, useEffectEvent, useState } from "react";
import ProposalSlidesPreview, { ProposalPageList } from "@/components/proposal/ProposalSlidesPreview";
import { downloadFile } from "@/lib/api";

type ProposalPreviewModalProps = {
  bidNtceNo: string;
  previewPath: string;
  previewVersion: string;
  initialPage: number;
  slideCount: number;
  renderAssistant: (selectedPage: number) => ReactNode;
  onClose: (page: number) => void;
};

export function PreviewPdfButton({ path }: { path: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      await downloadFile(path, "bid3-preview.pdf");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "미리보기 PDF를 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <button type="button" disabled={busy} onClick={download}
        className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50">
        {busy ? "PDF 준비 중…" : "미리보기 PDF 저장"}
      </button>
      {error && <p role="alert" className="absolute left-1/2 z-10 mt-1 w-56 -translate-x-1/2 rounded bg-red-50 p-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export default function ProposalPreviewModal({
  bidNtceNo,
  previewPath,
  previewVersion,
  initialPage,
  slideCount,
  renderAssistant,
  onClose,
}: ProposalPreviewModalProps) {
  const pageCount = Math.max(slideCount, 1);
  const [page, setSelectedPage] = useState(initialPage);
  const selectedPage = Math.min(page, pageCount);
  const closeWithEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape") onClose(selectedPage);
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // 팝업 뒤 페이지의 스크롤을 잠금

    window.addEventListener("keydown", closeWithEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeWithEscape);
    };
  }, []);

  return (
    <div
      aria-label="제안서 전체 화면 미리보기"
      aria-modal="true"
      className="fixed inset-0 z-[100] bg-slate-950/55 p-3 backdrop-blur-[1px] sm:p-5"
      role="dialog"
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-slate-300 bg-slate-100 shadow-2xl">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-950">
              제안서 전체 화면 미리보기
            </h2>
            <p className="text-xs text-slate-500">
              {selectedPage} / {pageCount}쪽
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <PreviewPdfButton key={previewVersion} path={previewPath} />
            <button
              aria-label="전체 화면 미리보기 닫기"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950"
              onClick={() => onClose(selectedPage)}
              title="닫기"
              type="button"
            >
              ×
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[54px_minmax(0,1fr)_320px]">
          <aside className="hidden min-h-0 overflow-y-auto border-r border-slate-200 bg-white px-1 py-2 lg:block">
            <ProposalPageList pageCount={pageCount} selectedPage={selectedPage} onSelect={setSelectedPage} />
          </aside>

          <main className="relative flex min-h-0 min-w-0 flex-col bg-slate-200">
            <div className="min-h-0 flex-1 p-1">
              <ProposalSlidesPreview key={previewVersion} bidNtceNo={bidNtceNo} onVisiblePageChange={setSelectedPage} selectedPage={selectedPage} slideCount={pageCount} />
            </div>
            <p className="shrink-0 border-t border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
              스크롤하거나 왼쪽 번호로 이동하세요. 최종 확정 전에는 검토용 초안입니다.
            </p>
          </main>

          <aside className="hidden min-h-0 overflow-hidden border-l border-slate-200 bg-white lg:block">
            {renderAssistant(selectedPage)}
          </aside>
        </div>
      </div>
    </div>
  );
}
