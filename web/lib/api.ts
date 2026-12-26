// 기본값은 같은 웹 주소의 프록시입니다. 원격 PC의 localhost를 호출하지 않습니다.
// 별도 API 배포를 사용하는 경우에만 direct 모드를 명시합니다.
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_MODE === "direct"
    ? (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000")
    : "";

export function downloadBlob(file: Blob, filename: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // 브라우저가 다운로드를 시작한 뒤 임시 URL을 정리합니다.
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export async function downloadFile(path: string, filename: string) {
  if (!path.startsWith("/api/")) throw new Error("다운로드 주소를 확인해 주세요.");
  const token = localStorage.getItem("auth_token");
  if (!token) throw new Error("로그인 후 파일을 내려받을 수 있습니다.");

  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Authorization: `Token ${token}` },
  }).catch(() => {
    throw new Error("파일을 내려받지 못했습니다. 연결을 확인해 주세요.");
  });
  const type = response.headers.get("content-type") ?? "";
  if (response.status === 401 || (response.ok && type.startsWith("text/html"))) {
    throw new Error("접속 상태를 확인하고 다시 로그인해 주세요.");
  }
  if (!response.ok || type.startsWith("application/json")) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "파일을 내려받지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
  const file = await response.blob();
  if (!file.size) throw new Error("받은 파일이 비어 있습니다. 다시 시도해 주세요.");
  downloadBlob(file, filename);
}
