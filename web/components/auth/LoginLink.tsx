"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export default function LoginLink({ className }: { className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const href = pathname.startsWith("/dashBoard/")
    ? `/login?next=${encodeURIComponent(pathname)}`
    : "/login";

  return (
    <Link className={className} href={href} onNavigate={(event) => {
      if (href === "/login" || !window.location.search) return;
      event.preventDefault();
      router.push(`/login?next=${encodeURIComponent(pathname + window.location.search)}`);
    }}>로그인</Link>
  );
}
