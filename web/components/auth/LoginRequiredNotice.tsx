import LoginLink from "@/components/auth/LoginLink";

export default function LoginRequiredNotice({
  message = "이 작업을 계속하려면 로그인해 주세요.",
  embedded = false,
}: { message?: string; embedded?: boolean }) {
  return (
    <div className={`${embedded ? "" : "app-panel mt-5 rounded-xl border"} px-5 py-10 text-center`}>
      <p className="text-sm text-slate-600">{message}</p>
      <LoginLink className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700" />
    </div>
  );
}
