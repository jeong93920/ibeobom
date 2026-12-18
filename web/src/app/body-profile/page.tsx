'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  HEIGHT_RANGE,
  WEIGHT_RANGE,
  type BodyInput,
  type BodyType,
} from '@ibeobom/fitting';
import { Button } from '@/components/ui/Button';
import { StateView } from '@/components/ui/StateView';
import { MannequinPreview } from '@/components/body/MannequinPreview';
import { MeasurementGuide } from '@/components/body/MeasurementGuide';
import { DeleteMyData } from '@/components/me/DeleteMyData';

interface BodyProfileResponse {
  profile: {
    user_id: string;
    height: number;
    weight: number;
    body_type: BodyType;
    detail_measurements: {
      shoulder_cm?: number;
      waist_cm?: number;
    } | null;
    updated_at: string;
  } | null;
}

const DEFAULT_PREVIEW: BodyInput = {
  heightCm: 170,
  weightKg: 65,
  bodyType: 'normal',
};

const BODY_TYPE_OPTIONS: Array<{
  value: BodyType;
  label: string;
  desc: string;
}> = [
  { value: 'slim', label: '마름', desc: '어깨·허리가 슬림한 편' },
  { value: 'normal', label: '보통', desc: '표준 비율' },
  { value: 'chubby', label: '통통', desc: '여유 있는 체형' },
];

const RANGES = {
  height: HEIGHT_RANGE,
  weight: WEIGHT_RANGE,
  shoulder: { min: 30, max: 60 },
  waist: { min: 50, max: 140 },
} as const;

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : Number.NaN;
}

function buildValidBodyInput(values: {
  height: string;
  weight: string;
  bodyType: BodyType;
  shoulder: string;
  waist: string;
}): { input: BodyInput | null; warnings: string[] } {
  const warnings: string[] = [];

  const h = Number(values.height);
  const w = Number(values.weight);

  const heightValid =
    values.height.trim() !== '' &&
    Number.isFinite(h) &&
    h >= RANGES.height.min &&
    h <= RANGES.height.max;
  if (!heightValid) {
    warnings.push(`키는 ${RANGES.height.min}~${RANGES.height.max}cm 사이로 입력해 주세요.`);
  }

  const weightValid =
    values.weight.trim() !== '' &&
    Number.isFinite(w) &&
    w >= RANGES.weight.min &&
    w <= RANGES.weight.max;
  if (!weightValid) {
    warnings.push(`몸무게는 ${RANGES.weight.min}~${RANGES.weight.max}kg 사이로 입력해 주세요.`);
  }

  const shoulder = parseOptionalNumber(values.shoulder);
  const shoulderValid =
    shoulder === undefined ||
    (!Number.isNaN(shoulder) &&
      shoulder >= RANGES.shoulder.min &&
      shoulder <= RANGES.shoulder.max);
  if (!shoulderValid) {
    warnings.push(`어깨너비는 ${RANGES.shoulder.min}~${RANGES.shoulder.max}cm 사이로 입력해 주세요.`);
  }

  const waist = parseOptionalNumber(values.waist);
  const waistValid =
    waist === undefined ||
    (!Number.isNaN(waist) &&
      waist >= RANGES.waist.min &&
      waist <= RANGES.waist.max);
  if (!waistValid) {
    warnings.push(`허리둘레는 ${RANGES.waist.min}~${RANGES.waist.max}cm 사이로 입력해 주세요.`);
  }

  if (!heightValid || !weightValid || !shoulderValid || !waistValid) {
    return { input: null, warnings };
  }

  return {
    input: {
      heightCm: h,
      weightKg: w,
      bodyType: values.bodyType,
      shoulderCm: shoulder,
      waistCircumferenceCm: waist,
    },
    warnings: [],
  };
}

export default function BodyProfilePage() {
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'unauthorized' | 'error'
  >('loading');
  const [loadError, setLoadError] = useState('');

  const [height, setHeight] = useState('170');
  const [weight, setWeight] = useState('65');
  const [bodyType, setBodyType] = useState<BodyType>('normal');
  const [shoulder, setShoulder] = useState('');
  const [waist, setWaist] = useState('');
  const [showDetail, setShowDetail] = useState(false);

  const [previewInput, setPreviewInput] = useState<BodyInput>(DEFAULT_PREVIEW);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const updateFormAndPreview = (next: {
    height?: string;
    weight?: string;
    bodyType?: BodyType;
    shoulder?: string;
    waist?: string;
  }) => {
    const merged = {
      height: next.height ?? height,
      weight: next.weight ?? weight,
      bodyType: next.bodyType ?? bodyType,
      shoulder: next.shoulder ?? shoulder,
      waist: next.waist ?? waist,
    };

    if (next.height !== undefined) setHeight(next.height);
    if (next.weight !== undefined) setWeight(next.weight);
    if (next.bodyType !== undefined) setBodyType(next.bodyType);
    if (next.shoulder !== undefined) setShoulder(next.shoulder);
    if (next.waist !== undefined) setWaist(next.waist);

    setSaveMessage(null);

    const { input } = buildValidBodyInput(merged);
    if (input) {
      setPreviewInput(input);
    }
  };

const applyProfileResponse = useCallback(
    async (res: Response, isCancelled?: () => boolean) => {
      if (res.status === 401) {
        if (!isCancelled?.()) setStatus('unauthorized');
        return;
      }

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errData?.error ?? '체형 정보를 불러오지 못했습니다.');
      }

      const data = (await res.json()) as BodyProfileResponse;
      if (isCancelled?.()) return;

      if (data.profile) {
        const nextHeight = String(data.profile.height);
        const nextWeight = String(data.profile.weight);
        const nextType = data.profile.body_type;
        const nextShoulder =
          data.profile.detail_measurements?.shoulder_cm !== undefined
            ? String(data.profile.detail_measurements.shoulder_cm)
            : '';
        const nextWaist =
          data.profile.detail_measurements?.waist_cm !== undefined
            ? String(data.profile.detail_measurements.waist_cm)
            : '';

        setHeight(nextHeight);
        setWeight(nextWeight);
        setBodyType(nextType);
        setShoulder(nextShoulder);
        setWaist(nextWaist);
        if (nextShoulder || nextWaist) {
          setShowDetail(true);
        }

        const { input } = buildValidBodyInput({
          height: nextHeight,
          weight: nextWeight,
          bodyType: nextType,
          shoulder: nextShoulder,
          waist: nextWaist,
        });
        if (input) {
          setPreviewInput(input);
        }
      }

      setStatus('ready');
    },
    []
  );

  const retryFetchProfile = useCallback(async () => {
    setStatus('loading');
    setLoadError('');
    try {
      const res = await fetch('/api/body-profile', { cache: 'no-store' });
      await applyProfileResponse(res);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.'
      );
      setStatus('error');
    }
  }, [applyProfileResponse]);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/body-profile', { cache: 'no-store' })
      .then((res) => applyProfileResponse(res, () => cancelled))
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.'
        );
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [applyProfileResponse]);

  // 지운 치수가 화면에 남지 않게 처음 값으로 되돌린다.
  const resetForm = () => {
    setHeight('170');
    setWeight('65');
    setBodyType('normal');
    setShoulder('');
    setWaist('');
    setShowDetail(false);
    setPreviewInput(DEFAULT_PREVIEW);
    setSaveMessage(null);
  };

  const validation = buildValidBodyInput({
    height,
    weight,
    bodyType,
    shoulder,
    waist,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);

    if (!validation.input) {
      setSaveMessage({
        type: 'error',
        text: validation.warnings[0] ?? '입력값을 다시 확인해 주세요.',
      });
      return;
    }

    setSaving(true);
    try {
      const detailMeasurements: Record<string, number> = {};
      if (validation.input.shoulderCm !== undefined) {
        detailMeasurements.shoulder_cm = validation.input.shoulderCm;
      }
      if (validation.input.waistCircumferenceCm !== undefined) {
        detailMeasurements.waist_cm = validation.input.waistCircumferenceCm;
      }

      const res = await fetch('/api/body-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          height: validation.input.heightCm,
          weight: validation.input.weightKg,
          body_type: validation.input.bodyType,
          detail_measurements:
            Object.keys(detailMeasurements).length > 0
              ? detailMeasurements
              : null,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errData?.error ?? '저장에 실패했습니다.');
      }

      setSaveMessage({
        type: 'success',
        text: '내 마네킹 정보가 저장되었습니다.',
      });
    } catch (err) {
      setSaveMessage({
        type: 'error',
        text:
          err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 pb-16 pt-6">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">내 마네킹 설정</h1>
          <p className="mt-1 text-xs text-[#666666]">
            키·몸무게·체형만 입력하면 전신 사진 없이 내 체형 마네킹이 만들어집니다.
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
        <StateView
          type="loading"
          title="체형 정보를 불러오는 중입니다"
          description="저장된 마네킹 설정을 확인하고 있습니다."
        />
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
          onAction={() => void retryFetchProfile()}
        />
      )}

      {status === 'ready' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_280px] md:items-start">
          {/* 모바일에서는 미리보기가 위에 오도록 배치 */}
          <div className="order-1 md:order-2 md:sticky md:top-18">
            <MannequinPreview input={previewInput} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="order-2 flex flex-col gap-5 rounded-xl border border-[#E5E5E5] bg-white p-4 sm:p-5 md:order-1"
          >
            {/* 키 / 몸무게 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="body-height"
                  className="text-xs font-semibold text-[#111111]"
                >
                  키 (cm) <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="body-height"
                  type="number"
                  inputMode="decimal"
                  min={RANGES.height.min}
                  max={RANGES.height.max}
                  step="0.5"
                  value={height}
                  onChange={(e) =>
                    updateFormAndPreview({ height: e.target.value })
                  }
                  placeholder="170"
                  className="h-10 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                  required
                />
                <span className="text-[11px] text-[#666666]">{RANGES.height.min} ~ {RANGES.height.max}cm</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="body-weight"
                  className="text-xs font-semibold text-[#111111]"
                >
                  몸무게 (kg) <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="body-weight"
                  type="number"
                  inputMode="decimal"
                  min={RANGES.weight.min}
                  max={RANGES.weight.max}
                  step="0.5"
                  value={weight}
                  onChange={(e) =>
                    updateFormAndPreview({ weight: e.target.value })
                  }
                  placeholder="65"
                  className="h-10 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                  required
                />
                <span className="text-[11px] text-[#666666]">{RANGES.weight.min} ~ {RANGES.weight.max}kg</span>
              </div>
            </div>

            {/* 체형 선택 */}
            <fieldset className="flex flex-col gap-2">
              <legend className="text-xs font-semibold text-[#111111]">
                체형 선택 <span className="text-[#DC2626]">*</span>
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {BODY_TYPE_OPTIONS.map((option) => {
                  const active = bodyType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        updateFormAndPreview({ bodyType: option.value })
                      }
                      aria-pressed={active}
                      className={[
                        'flex flex-col items-center rounded-lg border px-2 py-2.5 text-center transition-colors',
                        active
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-[#E5E5E5] bg-white text-[#111111] hover:bg-[#F5F5F5]',
                      ].join(' ')}
                    >
                      <span className="text-sm font-semibold">
                        {option.label}
                      </span>
                      <span
                        className={[
                          'mt-0.5 text-[10px]',
                          active ? 'text-neutral-300' : 'text-[#666666]',
                        ].join(' ')}
                      >
                        {option.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* 세부 치수 (선택) */}
            <div className="border-t border-[#E5E5E5] pt-4">
              <button
                type="button"
                onClick={() => setShowDetail((prev) => !prev)}
                className="flex w-full items-center justify-between text-left"
              >
                <div>
                  <span className="text-xs font-semibold text-[#111111]">
                    세부 치수 입력 (선택)
                  </span>
                  <p className="mt-0.5 text-[11px] text-[#666666]">
                    어깨너비나 허리둘레를 알고 있다면 더 정확하게 맞춰드려요.
                  </p>
                </div>
                <span className="ml-2 shrink-0 rounded-md bg-[#F5F5F5] px-2 py-1 text-[11px] font-semibold text-[#111111]">
                  {showDetail ? '접기' : '펼치기'}
                </span>
              </button>

              {showDetail && (
                <div className="mt-4 flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="body-shoulder"
                        className="text-xs font-semibold text-[#111111]"
                      >
                        어깨너비 (cm)
                      </label>
                      <input
                        id="body-shoulder"
                        type="number"
                        inputMode="decimal"
                        min={RANGES.shoulder.min}
                        max={RANGES.shoulder.max}
                        step="0.5"
                        value={shoulder}
                        onChange={(e) =>
                          updateFormAndPreview({ shoulder: e.target.value })
                        }
                        placeholder="예: 45"
                        className="h-10 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#666666]">
                        30 ~ 60cm
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="body-waist"
                        className="text-xs font-semibold text-[#111111]"
                      >
                        허리둘레 (cm)
                      </label>
                      <input
                        id="body-waist"
                        type="number"
                        inputMode="decimal"
                        min={RANGES.waist.min}
                        max={RANGES.waist.max}
                        step="0.5"
                        value={waist}
                        onChange={(e) =>
                          updateFormAndPreview({ waist: e.target.value })
                        }
                        placeholder="예: 78"
                        className="h-10 rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#666666]">
                        50 ~ 140cm
                      </span>
                    </div>
                  </div>

                  <MeasurementGuide />
                </div>
              )}
            </div>

            {/* 실시간 범위 경고 */}
            {validation.warnings.length > 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {validation.warnings[0]} (유효한 값이 입력되기 전까지 이전
                마네킹을 유지합니다.)
              </p>
            )}

            {/* 저장 결과 메시지 */}
            {saveMessage && (
              <div
                className={[
                  'flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium',
                  saveMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-[#DC2626]',
                ].join(' ')}
              >
                <span>{saveMessage.text}</span>
                {saveMessage.type === 'success' && (
                  <Link
                    href="/cart"
                    className="underline underline-offset-2 hover:text-emerald-950"
                  >
                    장바구니로 이동
                  </Link>
                )}
              </div>
            )}

            <Button
              type="submit"
              disabled={saving || !validation.input}
              className="h-11 w-full"
            >
              {saving ? '저장 중...' : '마네킹 저장하기'}
            </Button>
          </form>
        </div>
      )}

      {status === 'ready' && (
        <section className="mt-8 flex items-center justify-between gap-3 rounded-xl border border-[#E5E5E5] bg-white p-4 sm:p-5">
          <div>
            <h2 className="text-sm font-semibold text-[#111111]">내 기준 옷</h2>
            <p className="mt-1 text-xs text-[#666666]">
              잘 맞는 옷의 치수를 넣으면 새 옷 사이즈와 비교할 수 있습니다.
            </p>
          </div>
          <Link
            href="/reference-garments"
            className="shrink-0 rounded-lg border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5]"
          >
            치수 입력
          </Link>
        </section>
      )}

      {status === 'ready' && <DeleteMyData onDeleted={resetForm} />}
    </main>
  );
}