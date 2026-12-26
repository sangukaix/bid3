// ‘예산’, ‘반영하지 마세요’ 같은 문장은 승인 명령이 아닙니다.
export function revisionDecision(message: string) {
  const command = message.trim().replace(/\s+/g, "").replace(/[.!。！]+$/, "");
  if (/^(네|예|응|좋아|좋아요|확인|해줘|해주세요|(?:네,?)?(?:진행|반영)(?:해줘|해주세요)?)$/.test(command)) {
    return "apply";
  }
  if (/^(아니|아니요|취소|취소해줘|취소해주세요|하지마|하지마세요)$/.test(command)) {
    return "cancel";
  }
  return null;
}
