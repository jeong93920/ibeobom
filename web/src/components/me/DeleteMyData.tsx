'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { isBodyProfileDeleted } from '@/lib/me/delete-my-data';

type Step = 'idle' | 'confirm' | 'deleting' | 'done';

// onDeleted: 체형 정보가 지워졌을 때 부른다 (다른 정보를 못 지웠어도)
export function DeleteMyData({ onDeleted }: { onDeleted: () => void }) {
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState('');

  // 다른 화면에 다녀오면 "삭제했습니다" 안내를 지운다 (화면이 숨겨졌다 다시 보여서 그냥 두면 계속 남는다)
  useEffect(() => () => setStep((s) => (s === 'done' ? 'idle' : s)), []);

  const handleDelete = async () => {
    setStep('deleting');
    setError('');
    try {
      const res = await fetch('/api/me/data', { method: 'DELETE' });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
          failed?: unknown;
        } | null;
        if (isBodyProfileDeleted(data?.failed)) onDeleted();
        throw new Error(data?.error ?? '삭제하지 못했습니다. 다시 시도해 주세요.');
      }
      setStep('done');
      onDeleted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : '삭제하지 못했습니다. 다시 시도해 주세요.',
      );
      setStep('confirm');
    }
  };

  return (
    <section
      aria-labelledby="delete-my-data-title"
      className="mt-8 rounded-xl border border-[#E2E6EB] bg-white p-4 sm:p-5"
    >
      <h2
        id="delete-my-data-title"
        className="text-sm font-semibold text-[#0F1217]"
      >
        내 정보 삭제
      </h2>
      <p className="mt-1 text-xs text-[#5E6773]">
        체형 정보, 기준 옷 치수, 내 옷장과 옷 사진, 저장한 코디와 공유 링크를 한 번에
        지웁니다. 계정과 장바구니는 그대로 남습니다.
      </p>

      {(step === 'idle' || step === 'done') && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => setStep('confirm')}
        >
          내 정보 삭제
        </Button>
      )}

      {(step === 'confirm' || step === 'deleting') && (
        <div className="mt-3 rounded-lg bg-red-50 p-3">
          <p className="text-xs font-semibold text-[#DC2626]">
            지우면 되돌릴 수 없습니다. 정말 삭제할까요?
          </p>
          <div className="mt-3 flex gap-2">
            <Button
              variant="outline"
              size="sm"
              autoFocus
              disabled={step === 'deleting'}
              onClick={() => {
                setError('');
                setStep('idle');
              }}
            >
              취소
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={step === 'deleting'}
              onClick={() => void handleDelete()}
            >
              {step === 'deleting' ? '삭제 중...' : '모두 삭제'}
            </Button>
          </div>
        </div>
      )}

      <p role="status" className="mt-2 text-xs font-medium text-emerald-800 empty:hidden">
        {step === 'done' ? '내 정보를 모두 삭제했습니다.' : ''}
      </p>
      <p role="alert" className="mt-2 text-xs font-medium text-[#DC2626] empty:hidden">
        {error}
      </p>
    </section>
  );
}
