"use client";

import { DragEvent, useRef, useState } from "react";

import { API_BASE_URL } from "@/lib/api";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];

export type ExtractedBusinessInfo = {
  company_name?: string | null;
  business_registration_number?: string | null;
  representative_name?: string | null;
  address?: string | null;
};

type BusinessRegistrationUploadProps = {
  onExtracted: (data: ExtractedBusinessInfo) => void;
};

export default function BusinessRegistrationUpload({ onExtracted }: BusinessRegistrationUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  async function analyzeFile(file: File) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      setMessage("PDF, JPG, PNG 파일만 사용할 수 있습니다.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setMessage("파일 크기는 5MB 이하여야 합니다.");
      return;
    }

    const token = localStorage.getItem("auth_token");
    if (!token) {
      setMessage("로그인 후 사용할 수 있습니다.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
    setIsAnalyzing(true);
    setMessage("사업자등록증에 적힌 정보를 확인하고 있습니다.");

    try {
      const response = await fetch(`${API_BASE_URL}/api/company-profile/business-registration/`, {
        method: "POST",
        headers: { Authorization: `Token ${token}` },
        body: formData,
        signal: controller.signal,
      });
      const contentType = response.headers.get("content-type") ?? "";
      const data = contentType.includes("application/json")
        ? (await response.json()) as ExtractedBusinessInfo & { error?: string }
        : { error: `분석 서버 요청에 실패했습니다. (${response.status})` };

      if (!response.ok) {
        setMessage(data.error ?? "사업자등록증을 읽지 못했습니다.");
        return;
      }

      onExtracted(data);
      setMessage("저장 전에 자동 입력된 내용에 오타가 없는지 확인해 주세요.");
    } catch (error) {
      setMessage(
        error instanceof DOMException && error.name === "AbortError"
          ? "분석 시간이 오래 걸려 중단했습니다. 이미지 파일로 다시 시도해 주세요."
          : "사업자등록증 분석 서버에 연결할 수 없습니다.",
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsAnalyzing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    if (isAnalyzing) return;
    const file = event.dataTransfer.files[0];
    if (file) void analyzeFile(file);
  }

  return (
    <section
      aria-labelledby="company-registration-title"
      className="rounded-xl border border-blue-200 bg-blue-50/60 px-5 py-4 sm:px-6"
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="text-base font-bold text-slate-900" id="company-registration-title">사업자등록증으로 기본 정보 채우기</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">서류를 올리면 회사명, 등록번호, 대표자명, 주소를 읽어 입력합니다.</p>
        </div>
        <div
          className={`relative flex min-h-10 shrink-0 items-center overflow-hidden rounded-md border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-800 transition-colors focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-offset-2 ${
            isAnalyzing ? "cursor-wait text-slate-500" : "cursor-pointer hover:border-blue-400 hover:bg-blue-100"
          }`}
        >
          <span className="pointer-events-none">
            {isAnalyzing ? "분석 중..." : "파일 선택"}
          </span>
          <input
            accept="application/pdf,image/jpeg,image/png"
            aria-label="사업자등록증 파일 선택"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-wait"
            disabled={isAnalyzing}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void analyzeFile(file);
            }}
            ref={fileInputRef}
            type="file"
          />
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">PDF, JPG, PNG · 최대 5MB</p>
      {message && <p className="mt-2 text-sm text-blue-700" role="status">{message}</p>}
    </section>
  );
}
