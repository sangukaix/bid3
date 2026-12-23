"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function DashboardTopbar() { // 대시보드에서 공통으로 보이는 상단 바
  const studio = usePathname().startsWith("/dashBoard/presentations");
  return (
    <header className="dashboard-topbar hidden h-[60px] items-center justify-between border-b border-line bg-surface px-5 md:flex lg:px-8">
      <p className="border-l-2 border-primary pl-3 text-sm font-semibold text-slate-900">{studio ? "발표자료 작업실" : "입찰 업무 공간"}</p>
      <div className="flex items-center gap-2">
        <Link className="rounded-md px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50" href="/mainPage#product-demo">서비스 시연</Link>
        <Link
          className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
          href="/mainPage"
        >
          메인으로
        </Link>
      </div>
    </header>
  );
}
