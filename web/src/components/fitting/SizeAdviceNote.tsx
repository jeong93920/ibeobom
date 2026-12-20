import { useState } from 'react';
import Link from 'next/link';
import type { RoomItem } from '@/lib/fitting/room-items';
import { sizeAdvice, type References } from '@/lib/fitting/size-advice';

type Explain = { state: 'idle' | 'loading' } | { state: 'done' | 'failed'; text: string };

const FAILED = '설명을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';

// 내 기준 옷과 비교한 추천 사이즈. 숫자와 추천은 바로 계산하고, 문장 설명은 누를 때만 서버(/api/size)에 묻는다
export function SizeAdviceNote({ item, size, references }: { item: RoomItem; size: string; references: References }) {
  const [explain, setExplain] = useState<Explain>({ state: 'idle' });
  const advice = sizeAdvice(item, size, references);
  if (!advice) return null;

  async function ask() {
    setExplain({ state: 'loading' });
    try {
      const res = await fetch(`/api/size/${item.productId}?cartItemId=${item.id}`, { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as { explanation?: string; error?: string } | null;
      if (!res.ok || !data?.explanation) return setExplain({ state: 'failed', text: data?.error ?? FAILED });
      setExplain({ state: 'done', text: data.explanation });
    } catch {
      setExplain({ state: 'failed', text: FAILED });
    }
  }

  const link = 'font-semibold text-[#0F1217] underline underline-offset-2';
  const register = (text: string) => (
    <Link href="/reference-garments" className={link}>
      {text}
    </Link>
  );

  return (
    <div className="mt-2 border-l-2 border-[#0F1217] bg-[#F3F5F8] px-3 py-2 text-xs leading-5 text-[#5E6773]">
      {advice.state === 'needReference' && (
        <p>
          잘 맞는 {advice.kind === 'top' ? '상의' : '하의'}를 등록하면 추천 사이즈를 알려 줘요.{' '}
          {register('기준 옷 등록')}
        </p>
      )}
      {advice.state === 'lacking' && (
        <p>
          기준 옷이나 이 상품에 {advice.field} 실측이 없어서 사이즈를 추천하지 못해요. {register('기준 옷 보기')}
        </p>
      )}
      {advice.state === 'ok' && (
        <p className="font-semibold text-[#0F1217]">
          추천 사이즈 {advice.sizes.join(', ')}
          <span className="font-normal text-[#5E6773]"> · 내 기준 옷과 가장 비슷해요</span>
        </p>
      )}
      {advice.state !== 'needReference' && advice.diff && (
        <p>
          {size} 사이즈는 내 기준 옷보다 {advice.diff}
        </p>
      )}
      {advice.state === 'ok' && advice.outer && (
        <p>상의 기준으로 비교했어요. 안에 옷을 입는다면 더 여유 있게 고르세요.</p>
      )}
      {advice.state === 'ok' && item.productId && explain.state !== 'done' && (
        <button type="button" onClick={() => void ask()} disabled={explain.state === 'loading'} className={link}>
          {explain.state === 'loading' ? '설명을 쓰는 중…' : '추천 이유 보기'}
        </button>
      )}
      {'text' in explain && (
        <p role="status" className="mt-1">
          {explain.text}
        </p>
      )}
    </div>
  );
}
