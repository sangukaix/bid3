import test from "node:test";
import assert from "node:assert/strict";
import { revisionDecision } from "../components/chat/revisionDecision.ts";

test("only complete approval and cancellation commands affect pending edits", () => {
  for (const message of ["네", "네, 반영해 주세요!", "진행해줘", "반영", "좋아요."]) {
    assert.equal(revisionDecision(message), "apply", message);
  }
  for (const message of ["아니요", "취소해 주세요", "하지 마세요."]) {
    assert.equal(revisionDecision(message), "cancel", message);
  }
  for (const message of [
    "예산은 얼마예요?", "네 번째 페이지 말고요", "확인하지 마세요", "반영하지 마세요",
    "진행 상황은?", "취소하면 어떻게 되나요?", "네?", "좋아요. 그런데 잠깐만요", "",
  ]) {
    assert.equal(revisionDecision(message), null, message);
  }
});
