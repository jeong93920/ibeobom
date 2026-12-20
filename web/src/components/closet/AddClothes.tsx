'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { RgbaImage } from '@ibeobom/fitting';
import { Button } from '@/components/ui/Button';
import {
  CATEGORY_LABELS,
  MEASUREMENT_FIELDS,
  type ClosetCategory,
} from '@/lib/closet/closet';
import { makeCutout, readPhoto, type Strength } from '@/lib/closet/prepare-photo';

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ClosetCategory[];

const STRENGTHS: Array<{ value: Strength; label: string }> = [
  { value: 'weak', label: '약하게' },
  { value: 'normal', label: '보통' },
  { value: 'strong', label: '강하게' },
  { value: 'keep', label: '그대로 두기' },
];

function choiceClass(active: boolean) {
  return [
    'h-9 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-50',
    active
      ? 'border-[#0F1217] bg-[#0F1217] text-white'
      : 'border-[#E2E6EB] bg-white text-[#0F1217] hover:bg-[#F3F5F8]',
  ].join(' ');
}

export function AddClothes({
  onAdded,
  onCancel,
}: {
  onAdded: () => void;
  onCancel: () => void;
}) {
  const [photo, setPhoto] = useState<RgbaImage | null>(null);
  const [strength, setStrength] = useState<Strength>('normal');
  const [cutout, setCutout] = useState<{ blob: Blob; url: string } | null>(null);
  const [category, setCategory] = useState<ClosetCategory | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'photo' | 'save' | null>(null);
  const [error, setError] = useState('');

  // 화면을 떠날 때 마지막 미리보기 주소를 정리한다
  const previewUrl = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );

  const showCutout = (blob: Blob | null) => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = blob ? URL.createObjectURL(blob) : null;
    setCutout(
      blob && previewUrl.current ? { blob, url: previewUrl.current } : null,
    );
  };

  const runPhoto = async (work: () => Promise<Blob>) => {
    setBusy('photo');
    setError('');
    try {
      showCutout(await work());
    } catch (err) {
      showCutout(null);
      setError(err instanceof Error ? err.message : '사진을 처리하지 못했습니다.');
    } finally {
      setBusy(null);
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setPhoto(null);
    void runPhoto(async () => {
      const next = await readPhoto(file);
      setPhoto(next);
      return makeCutout(next, strength);
    });
  };

  const handleStrength = (next: Strength) => {
    setStrength(next);
    if (photo) void runPhoto(() => makeCutout(photo, next));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!cutout || !category) return;

    const measurements: Record<string, number> = {};
    for (const { key } of MEASUREMENT_FIELDS[category]) {
      const raw = values[key]?.trim();
      if (raw) measurements[key] = Number(raw);
    }

    const form = new FormData();
    form.set('photo', cutout.blob, 'clothes.png');
    form.set('category', category);
    form.set('measurements', JSON.stringify(measurements));

    setBusy('save');
    setError('');
    try {
      const res = await fetch('/api/closet', { method: 'POST', body: form });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? '옷을 저장하지 못했습니다.');
      }
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : '옷을 저장하지 못했습니다.');
      setBusy(null);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-6 flex flex-col gap-5 rounded-xl border border-[#E2E6EB] bg-white p-4 sm:p-5"
    >
      <div>
        <h2 className="text-sm font-semibold text-[#0F1217]">내 옷 사진 등록</h2>
        <p className="mt-1 text-xs text-[#5E6773]">
          옷과 색이 다른 단색 바닥이나 벽에 펼쳐 놓고, 옷 전체가 나오게 찍으면 배경이
          잘 지워집니다. 사람이 나오지 않게 옷만 찍어 주세요.
        </p>
        <p className="mt-1 text-xs text-[#5E6773]">
          사진은 다른 사용자에게 보이지 않습니다. AI 피팅에서 이 옷을 눌러 입힐 때만
          배경을 지운 사진을 구글 AI(Gemini)로 보냅니다.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="closet-photo" className="text-xs font-semibold text-[#0F1217]">
          옷 사진 <span className="text-[#DC2626]">*</span>
        </label>
        <input
          id="closet-photo"
          type="file"
          accept="image/*"
          disabled={busy !== null}
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="w-full text-xs text-[#5E6773] file:mr-3 file:h-9 file:rounded-lg file:border file:border-solid file:border-[#E2E6EB] file:bg-white file:px-3 file:text-xs file:font-semibold file:text-[#0F1217]"
        />
      </div>

      {photo && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-semibold text-[#0F1217]">
            배경 지우기
          </legend>
          <div className="flex flex-wrap gap-2">
            {STRENGTHS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={strength === option.value}
                disabled={busy !== null}
                onClick={() => handleStrength(option.value)}
                className={choiceClass(strength === option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#5E6773]">
            옷까지 지워지면 약하게, 배경이 남으면 강하게 바꿔 보세요.
          </p>
        </fieldset>
      )}

      {cutout && (
        <div className="flex justify-center rounded-lg border border-[#E2E6EB] bg-[repeating-conic-gradient(#E5E5E5_0%_25%,#FFFFFF_0%_50%)] bg-[length:16px_16px] p-3">
          {/* 브라우저 안에서 만든 blob 주소라 next/image를 쓸 수 없다 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cutout.url}
            alt="배경을 지운 옷 미리보기"
            className="max-h-64 max-w-full object-contain"
          />
        </div>
      )}

      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-[#0F1217]">
          옷 종류 <span className="text-[#DC2626]">*</span>
        </legend>
        <div className="flex gap-2">
          {CATEGORIES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              onClick={() => setCategory(value)}
              className={choiceClass(category === value)}
            >
              {CATEGORY_LABELS[value]}
            </button>
          ))}
        </div>
      </fieldset>

      {category && (
        <fieldset>
          <legend className="text-xs font-semibold text-[#0F1217]">
            실측 (cm, 선택)
          </legend>
          <p className="mb-3 mt-1 text-xs text-[#5E6773]">
            비워 두면 옷 종류별 기본 크기로 입혀집니다. 단면은 옷을 펼쳐 놓고 잰
            너비입니다.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {MEASUREMENT_FIELDS[category].map(({ key, label }) => (
              <div key={key} className="flex flex-col gap-1.5">
                <label htmlFor={`closet-${key}`} className="text-xs text-[#0F1217]">
                  {label}
                </label>
                <input
                  id={`closet-${key}`}
                  type="number"
                  inputMode="decimal"
                  min={0.1}
                  max={300}
                  step={0.1}
                  value={values[key] ?? ''}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="h-10 rounded-lg border border-[#E2E6EB] bg-white px-3 text-sm text-[#0F1217] focus:border-[#0F1217] focus:outline-none"
                />
              </div>
            ))}
          </div>
        </fieldset>
      )}

      <p role="alert" className="text-xs font-medium text-[#DC2626] empty:hidden">
        {error}
      </p>

      <div className="flex gap-2">
        <Button variant="outline" disabled={busy === 'save'} onClick={onCancel}>
          취소
        </Button>
        <Button
          type="submit"
          className="flex-1"
          isLoading={busy !== null}
          disabled={!cutout || !category}
        >
          {busy === 'photo'
            ? '사진 처리 중...'
            : busy === 'save'
              ? '저장 중...'
              : '옷장에 넣기'}
        </Button>
      </div>
    </form>
  );
}
