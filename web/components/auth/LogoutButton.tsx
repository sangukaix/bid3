"use client";

import { useState } from "react";

import { API_BASE_URL } from "@/lib/api";

export default function LogoutButton() {
  const [isLoggingOut, setIsLoggingOut] = useState(false); // 중복 클릭 방지 상태

  async function handleLogout() {
    const token = localStorage.getItem("auth_token"); // 로그인할 때 저장한 인증표
    setIsLoggingOut(true);

    try {
      if (token) {
        await fetch(`${API_BASE_URL}/api/auth/logout/`, {
          method: "POST",
          headers: { Authorization: `Token ${token}` }, // Django에 로그인 사용자 전달
          signal: AbortSignal.timeout(5000),
        });
      }
    } catch {
      // Local logout remains usable when the server cannot be reached.
    } finally {
      localStorage.removeItem("auth_token"); // 브라우저의 로그인 인증표 삭제
      localStorage.removeItem("auth_user"); // 브라우저의 사용자 정보 삭제
      window.location.reload(); // 현재 화면을 유지하면서 화면에 남은 회원 데이터를 지웁니다.
    }
  }

  return (
    <button
      className="rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:text-slate-400"
      disabled={isLoggingOut}
      onClick={handleLogout}
      type="button"
    >
      {isLoggingOut ? "로그아웃 중..." : "로그아웃"}
    </button>
  );
}
