'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ReferenceGarmentForm } from '@/components/reference-garments/ReferenceGarmentForm';
import { StateView } from '@/components/ui/StateView';
import type { ReferenceGarment } from '../../../../shared/types.ts';

type State =
  | { status: 'loading' | 'unauthorized' }
  | { status: 'error'; message: string }
  | { status: 'ready'; garments: ReferenceGarment[] };

const LOAD_ERROR = '기준 옷을 불러오지 못했어요.';

async function loadGarments(): Promise<State> {
  try {
    const res = await fetch('/api/reference-garments', { cache: 'no-store' });
    if (res.status === 401) return { status: 'unauthorized' };
    const data = (await res.json().catch(() => null)) as {
      referenceGarments?: ReferenceGarment[];
      error?: { message?: string };
    } | null;
    if (!res.ok || !data?.referenceGarments) {
      return { status: 'error', message: data?.error?.message ?? LOAD_ERROR };
    }
    return { status: 'ready', garments: data.referenceGarments };
  } catch {
    return { status: 'error', message: '인터넷 연결을 확인하고 다시 시도해 주세요.' };
  }
}

// /reference-garments (#15, F-04)
// 잘 맞는 내 옷의 실측을 상의·하의 하나씩 저장한다. 사이즈 비교(#16)의 기준이 된다.
export default function ReferenceGarmentsPage() {
  const [state, setState] = useState<State>({ status: 'loading' });
  // 입력칸이 알고 있는 저장된 값. 서버 값과 달라진 종류만 round를 올려 입력칸을 새로 만든다
  const known = useRef<Record<string, string | undefined>>({});
  const [rounds, setRounds] = useState({ top: 0, bottom: 0 });

  const show = useCallback((next: State) => {
    if (next.status === 'ready') {
      for (const category of ['top', 'bottom'] as const) {
        const now = JSON.stringify(next.garments.find((g) => g.category === category)?.measurements);
        if (now !== known.current[category]) setRounds((r) => ({ ...r, [category]: r[category] + 1 }));
        known.current[category] = now;
      }
    }
    setState(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadGarments().then((next) => {
      if (!cancelled) show(next);
    });
    return () => {
      cancelled = true;
    };
  }, [show]);

  const retry = useCallback(async () => {
    setState({ status: 'loading' });
    show(await loadGarments());
  }, [show]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-16 pt-6">
      <header className="mb-6">
        <h1 className="text-xl font-bold text-[#0F1217]">내 기준 옷</h1>
        <p className="mt-1 text-xs leading-5 text-[#5E6773]">
          잘 맞는 옷의 치수를 넣어 두면, 새 옷이 그 옷보다 얼마나 크고 작은지 비교할 수 있어요.
        </p>
      </header>

      {state.status === 'loading' && <StateView type="loading" title="기준 옷을 불러오는 중이에요" />}

      {state.status === 'unauthorized' && (
        <StateView
          type="empty"
          title="로그인이 필요해요"
          description="로그인하면 기준 옷을 저장할 수 있어요."
          extra={
            <Link
              href="/"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0F1217] px-4 text-xs font-semibold text-white hover:bg-[#262C35]"
            >
              로그인하러 가기
            </Link>
          }
        />
      )}

      {state.status === 'error' && (
        <StateView
          type="error"
          title={LOAD_ERROR}
          description={state.message === LOAD_ERROR ? undefined : state.message}
          actionLabel="다시 시도"
          onAction={() => void retry()}
        />
      )}

      {state.status === 'ready' && (
        <>
          <ul className="mb-4 list-disc rounded-lg bg-[#F3F5F8] py-3 pl-7 pr-3 text-xs leading-5 text-[#4F5864]">
            <li>옷을 바닥에 펼쳐 놓고 재요. 단면은 둘레가 아니라 한쪽 면의 가로 길이예요.</li>
            <li>그 옷을 산 쇼핑몰의 실측표를 보고 적어도 돼요.</li>
            <li>총장만 넣어도 저장되지만, 많이 넣을수록 비교가 정확해요.</li>
          </ul>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
            {(['top', 'bottom'] as const).map((category) => {
              const saved = state.garments.find((g) => g.category === category)?.measurements;
              // 메뉴를 옮겨도 화면이 숨겨졌다 그대로 다시 보인다(cacheComponents).
              // 그사이 내 정보를 삭제하는 등 저장된 값이 바뀌었으면 입력칸을 새로 만든다
              return (
                <ReferenceGarmentForm
                  key={`${category}-${rounds[category]}`}
                  category={category}
                  saved={saved}
                  onSaved={(measurements) => {
                    known.current[category] = JSON.stringify(measurements);
                  }}
                />
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
