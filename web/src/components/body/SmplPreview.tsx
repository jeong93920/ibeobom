'use client';

import Link from 'next/link';
import type { BodyInput, BodyType } from '@ibeobom/fitting';
import data from '@/lib/ai-fitting/data.json';
import { nearestBody, type FitBody } from '@/lib/ai-fitting/fit';

// 마네킹 설정 미리보기. 실제 사람 몸 비율 마네킹(SMPL) 3개 중 입력한 키·몸무게에 가장 가까운 것을 보여 준다.
// 피팅룸(/ai-fitting)도 같은 마네킹을 고르기 때문에, 여기서 본 몸 그대로 옷을 입혀 볼 수 있다.

const BODIES = data.bodies as unknown as FitBody[];

const BODY_TYPE_LABEL: Record<BodyType, string> = {
  slim: '마름',
  normal: '보통',
  chubby: '통통',
};

export function SmplPreview({ input }: { input: BodyInput }) {
  const body = nearestBody(BODIES, input.heightCm, input.weightKg);

  return (
    <div className="flex flex-col items-center rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-4">
      <div className="mb-2 flex w-full items-center justify-between">
        <span className="text-xs font-semibold text-[#111111]">마네킹 미리보기</span>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#666666] ring-1 ring-[#E5E5E5]">
          {input.heightCm}cm · {input.weightKg}kg · {BODY_TYPE_LABEL[input.bodyType ?? 'normal']}
        </span>
      </div>

      <div className="flex h-72 w-full justify-center overflow-hidden rounded-lg bg-[#D9D9D9] md:h-96">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/ai-fitting/${body.id}/mannequin.webp`}
          alt={`${body.label} 마네킹`}
          className="h-full w-auto"
          style={{ maskImage: 'linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)' }}
        />
      </div>

      <p className="mt-3 text-center text-xs leading-5 text-[#666666]">
        가장 가까운 마네킹: <span className="font-semibold text-[#111111]">{body.label}</span>
        <br />
        실제 사람 몸 비율 마네킹 3개 중에서 골라요.
      </p>
      <Link
        href="/ai-fitting"
        className="mt-2 rounded-full bg-[#111111] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#333333]"
      >
        이 마네킹으로 피팅룸 가기
      </Link>
    </div>
  );
}
