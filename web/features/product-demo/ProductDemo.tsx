"use client";

import { useRef, useState } from "react";
import storyboard from "./storyboard.json";
import demoBuild from "@/public/product-demo/build.json";

const source = `${storyboard.video}?v=${demoBuild.sha256}`;

export default function ProductDemo() {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);

  async function restart() {
    const player = video.current;
    if (!player) return;

    try {
      player.currentTime = 0;
      await player.play();
    } catch {
      // Native controls remain available if the browser declines scripted playback.
    }
  }

  return (
    <div className="w-full min-w-0 max-w-[35rem]">
      <div className="overflow-hidden rounded-2xl border border-line bg-neutral-100">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
          <h2 className="text-sm font-semibold">서비스 시연</h2>
          <p className="text-xs tabular-nums text-muted">{Math.round(demoBuild.duration)}초 · 한국어 자막</p>
        </div>
        <video
          ref={video}
          aria-label="AI입찰비서 서비스 소개 영상"
          aria-describedby="product-demo-description"
          className="block aspect-video w-full bg-neutral-900 object-contain"
          src={source}
          poster={`${storyboard.poster}?v=${demoBuild.sha256}`}
          controls
          muted
          playsInline
          preload="none"
          onPlay={() => setError(false)}
          onError={() => setError(true)}
        >
          <track kind="captions" src={`${storyboard.captions}?v=${demoBuild.sha256}`} srcLang="ko" label="한국어" default />
          소개 영상을 재생할 수 없습니다. 영상을 다운로드해 주세요.
        </video>
        {error && <p role="alert" className="px-4 pt-3 text-xs text-red-700 sm:px-5">영상을 불러오지 못했습니다. 아래 링크에서 다운로드할 수 있습니다.</p>}
        <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-1 sm:px-5">
          <button type="button" onClick={() => void restart()} className="inline-flex min-h-10 items-center rounded text-xs font-medium text-muted hover:underline">처음부터 보기</button>
          <a href={source} download="AI입찰비서-서비스-소개.mp4" className="inline-flex min-h-10 items-center gap-1.5 rounded text-xs font-medium text-muted hover:underline">영상 다운로드 <span aria-hidden="true">↓</span></a>
        </div>
      </div>

      <p id="product-demo-description" className="mt-2.5 text-sm leading-6 text-muted">가상 회사 자료를 사용한 시연 영상입니다.</p>
    </div>
  );
}
