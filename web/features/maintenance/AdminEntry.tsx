"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { API_BASE_URL } from "@/lib/api";
export default function AdminEntry() {
 const [allowed,setAllowed]=useState(false); const pathname=usePathname();
 useEffect(()=>{
  let cancelled=false;
  const token=localStorage.getItem("auth_token");
  // 로그인 응답은 메뉴 표시용입니다. 실제 권한은 각 관리자 API가 검증합니다.
  let staff: boolean | undefined;
  try { staff=JSON.parse(localStorage.getItem("auth_user") ?? "null")?.is_staff; }
  catch { staff=undefined; }
  if(!token || typeof staff==="boolean"){
   const timer=window.setTimeout(()=>setAllowed(Boolean(token) && staff===true),0);
   return()=>window.clearTimeout(timer);
  }
  // 이전 버전으로 로그인한 세션은 기존 권한 조회를 유지합니다.
  fetch(API_BASE_URL+"/api/maintenance/routing/",{headers:{Authorization:"Token "+token}})
   .then(r=>{if(!cancelled)setAllowed(r.ok);}).catch(()=>{if(!cancelled)setAllowed(false);});
  return ()=>{cancelled=true;};
 },[pathname]);
 if(!allowed || pathname.startsWith("/maintenance"))return null;
 return <Link href="/maintenance" aria-label="관리자 유지보수" title="관리자 유지보수"
  className="fixed bottom-3 right-3 z-40 flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 bg-white/90 text-slate-500 shadow hover:text-blue-700">●</Link>;
}
