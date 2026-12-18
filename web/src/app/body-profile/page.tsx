'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { HEIGHT_RANGE, WEIGHT_RANGE, type BodyType } from '@ibeobom/fitting';
import { StateView } from '@/components/ui/StateView';
import { MannequinBuilder, type BuilderBody } from '@/components/body/MannequinBuilder';
import { DeleteMyData } from '@/components/me/DeleteMyData';

interface SavedMannequin {
  sex: 'm' | 'f';
  u: Record<string, number>;
  type: string | null;
  skin?: string;
  measures: Record<string, number>;
}

interface BodyProfileResponse {
  profile: {
    height: number;
    weight: number;
    body_type: BodyType;
    detail_measurements: { waist_cm?: number; mannequin?: SavedMannequin } | null;
  } | null;
}

// 다른 화면(담은 옷 입혀보기, 코디 비교)은 아직 마름·보통·통통 세 가지로 체형을 쓴다.
// 마네킹 만들기에서 고른 체형 이름을 그 셋 중 가까운 것으로 바꿔 같이 저장한다
function toBodyType(name: string | null): BodyType {
  if (name === '마른') return 'slim';
  if (name === '통통' || name === '배 나온') return 'chubby';
  return 'normal';
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export default function BodyProfilePage() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'unauthorized' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [initial, setInitial] = useState<Partial<BuilderBody> | null>(null);
  // 지운 뒤에는 마네킹 화면을 새로 띄워 처음 몸으로 돌린다
  const [builderKey, setBuilderKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const apply = useCallback(async (res: Response, isCancelled?: () => boolean) => {
    try {
      if (isCancelled?.()) return;
      if (res.status === 401) {
        setStatus('unauthorized');
        return;
      }
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error ?? '체형 정보를 불러오지 못했습니다.');
      }
      const data = (await res.json()) as BodyProfileResponse;
      if (isCancelled?.()) return;
      const p = data.profile;
      const mq = p?.detail_measurements?.mannequin;
      setInitial(
        p
          ? {
              sex: mq?.sex ?? 'm',
              cm: Number(p.height),
              kg: Number(p.weight),
              u: mq?.u ?? {},
              bodyType: mq?.type ?? null,
              skin: mq?.skin,
            }
          : null,
      );
      setStatus('ready');
    } catch (err) {
      if (isCancelled?.()) return;
      setLoadError(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.');
      setStatus('error');
    }
  }, []);

  const load = useCallback(
    (isCancelled?: () => boolean) =>
      fetch('/api/body-profile', { cache: 'no-store' })
        .then((res) => apply(res, isCancelled))
        .catch(() => {
          if (isCancelled?.()) return;
          setLoadError('체형 정보를 불러오지 못했습니다.');
          setStatus('error');
        }),
    [apply],
  );

  useEffect(() => {
    let cancelled = false;
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load]);

  const save = async (body: BuilderBody) => {
    setSaving(true);
    setMessage(null);
    try {
      const waist = body.measures.waist;
      const res = await fetch('/api/body-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          height: clamp(body.cm, HEIGHT_RANGE.min, HEIGHT_RANGE.max),
          weight: clamp(body.kg, WEIGHT_RANGE.min, WEIGHT_RANGE.max),
          body_type: toBodyType(body.bodyType),
          detail_measurements: {
            ...(waist ? { waist_cm: Math.round(clamp(waist, 50, 140)) } : {}),
            mannequin: { sex: body.sex, u: body.u, type: body.bodyType, skin: body.skin, measures: body.measures },
          },
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error ?? '저장에 실패했습니다.');
      }
      setInitial({ sex: body.sex, cm: body.cm, kg: body.kg, u: body.u, bodyType: body.bodyType, skin: body.skin });
      setMessage({ type: 'success', text: '내 마네킹을 저장했어요. 피팅룸이 이 몸에 가장 가까운 마네킹으로 시작해요.' });
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : '저장에 실패했습니다.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 pb-16 pt-6">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">내 마네킹 설정</h1>
          <p className="mt-1 text-xs text-[#666666]">
            성별, 키·몸무게, 체형을 정하면 실제 사람 몸 비율로 내 마네킹이 만들어지고 가슴·허리·허벅지 둘레까지 재 줘요.
          </p>
        </div>
        <Link
          href="/cart"
          className="shrink-0 rounded-lg border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5]"
        >
          장바구니
        </Link>
      </header>

      {status === 'loading' && (
        <StateView type="loading" title="체형 정보를 불러오는 중입니다" description="저장된 마네킹 설정을 확인하고 있습니다." />
      )}

      {status === 'unauthorized' && (
        <StateView
          type="empty"
          title="로그인이 필요합니다"
          description="로그인하면 내 키와 체형에 맞춘 마네킹을 저장하고 피팅룸에서 바로 입어볼 수 있습니다."
          extra={
            <Link
              href="/"
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#2B2B2B]"
            >
              로그인하러 가기
            </Link>
          }
        />
      )}

      {status === 'error' && (
        <StateView
          type="error"
          title="체형 정보를 불러오지 못했습니다"
          description={loadError}
          actionLabel="다시 시도"
          onAction={() => {
            setStatus('loading');
            setLoadError('');
            void load();
          }}
        />
      )}

      {status === 'ready' && (
        <>
          <MannequinBuilder key={builderKey} initial={initial} saving={saving} message={message} onSave={save} />
          <div className="mt-6">
            <DeleteMyData
              onDeleted={() => {
                setInitial(null);
                setMessage(null);
                setBuilderKey((k) => k + 1);
              }}
            />
          </div>
        </>
      )}
    </main>
  );
}
