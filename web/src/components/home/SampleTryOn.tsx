'use client';

import { useState } from 'react';

// 첫 화면의 예시 옷. 장바구니가 비어 있어도 누르면 예시 마네킹에 바로 입혀 본다.
// 미리 만들어 둔 그림(public/ai-fitting)을 겹치기만 해서 AI를 부르지 않는다.
const BODY = 'm175-70';
const SAMPLES = [
  { id: 'sweat', kind: 'top', size: 'S', name: '스웨트셔츠', meta: 'S ~ 3XL' },
  { id: 'tee', kind: 'top', size: 'M', name: '반팔 티셔츠', meta: 'S ~ 3XL' },
  { id: 'jean', kind: 'bottom', size: '32', name: '데님 팬츠', meta: '26 ~ 42' },
  { id: 'sweatp', kind: 'bottom', size: 'M', name: '스웨트 팬츠', meta: 'S ~ 2XL' },
] as const;
type Sample = (typeof SAMPLES)[number];

export function SampleTryOn() {
  const [worn, setWorn] = useState<{ top: Sample['id'] | null; bottom: Sample['id'] | null }>({ top: 'tee', bottom: 'jean' });
  const isOn = (s: Sample) => worn[s.kind] === s.id;
  // 하의 위에 상의를 겹친다
  const layers = SAMPLES.filter(isOn).sort((a, b) => a.kind.localeCompare(b.kind));

  return (
    <div className="grid gap-6 md:grid-cols-2 md:items-center">
      <div>
        <div
          role="img"
          aria-label={`예시 마네킹, 입은 옷: ${layers.map((s) => s.name).join(', ') || '없음'}`}
          className="flex h-[420px] justify-center overflow-hidden bg-[#E3E3E3] md:h-[560px]"
        >
          <div
            className="relative aspect-[600/1324] h-full"
            style={{ maskImage: 'linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)' }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/ai-fitting/${BODY}/mannequin.webp`} alt="" className="absolute inset-0 h-full w-full" />
            {layers.map((s) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={s.id} src={`/ai-fitting/${BODY}/${s.id}-${s.size}.webp`} alt="" className="absolute inset-0 h-full w-full" />
            ))}
          </div>
        </div>
        <p className="mt-3 text-xs text-[#6E7783]">예시 마네킹 (남자 175cm · 70kg)이에요. 옷을 누르면 입고, 다시 누르면 벗어요.</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {SAMPLES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={isOn(s)}
            onClick={() => setWorn((prev) => ({ ...prev, [s.kind]: prev[s.kind] === s.id ? null : s.id }))}
            className="group block text-left"
          >
            <span className={`relative block aspect-[4/5] border bg-[#E3E7EC] ${isOn(s) ? 'border-[#0F1217]' : 'border-transparent'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/ai-fitting/thumb-${s.id}.webp`}
                alt=""
                className="h-full w-full object-contain p-8 mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.03]"
              />
              {isOn(s) && <span className="absolute right-3 top-3 bg-[#0F1217] px-2 py-1 text-[11px] font-semibold text-white">입는 중</span>}
            </span>
            <span className="mt-3 block text-sm font-medium">{s.name}</span>
            <span className="mt-0.5 block text-xs text-[#6E7783]">{s.meta}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
