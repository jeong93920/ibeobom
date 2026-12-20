'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { toInputs, toMeasurements, type ReferenceCategory } from '@/lib/reference-garments/form';
import { CATEGORY_LABELS, measurementFields } from '../../../../shared/fix-fields.ts';

interface Props {
  category: ReferenceCategory;
  /** 저장된 실측. 없으면 아직 등록하지 않은 것 */
  saved: Record<string, number> | undefined;
  /** 저장에 성공했을 때 서버에 저장된 값을 알려 준다 */
  onSaved: (measurements: Record<string, number>) => void;
}

export function ReferenceGarmentForm({ category, saved, onSaved }: Props) {
  const [values, setValues] = useState(() => toInputs(category, saved));
  const [registered, setRegistered] = useState(saved !== undefined);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const label = CATEGORY_LABELS[category];

  const change = (name: string, value: string) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: '' }));
    setMessage(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const { measurements, errors: found } = toMeasurements(category, values);
    setErrors(found);
    const firstWrong = measurementFields(category).find((f) => found[f.name]);
    if (firstWrong) {
      document.getElementById(`${category}-${firstWrong.name}`)?.focus();
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/reference-garments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, measurements }),
      });
      const data = (await res.json().catch(() => null)) as {
        referenceGarment?: { measurements: Record<string, number> };
        error?: { message?: string };
      } | null;
      if (!res.ok || !data?.referenceGarment) {
        throw new Error(data?.error?.message ?? '저장하지 못했어요. 다시 시도해 주세요.');
      }
      // 서버가 0.1cm 단위로 반올림한 값을 보여 준다
      setValues(toInputs(category, data.referenceGarment.measurements));
      setRegistered(true);
      onSaved(data.referenceGarment.measurements);
      setMessage({ type: 'success', text: `${label} 기준 옷을 저장했어요.` });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '저장하지 못했어요. 다시 시도해 주세요.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={`${category}-title`}
      className="flex flex-col gap-4 rounded-xl border border-[#E2E6EB] bg-white p-4 sm:p-5"
    >
      <div className="flex items-center justify-between">
        <h2 id={`${category}-title`} className="text-sm font-semibold text-[#0F1217]">
          {label}
        </h2>
        <span className="text-xs text-[#5E6773]">{registered ? '등록됨' : '아직 없음'}</span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {measurementFields(category).map((field) => {
          const id = `${category}-${field.name}`;
          const error = errors[field.name];
          return (
            <div key={field.name} className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={id} className="text-xs font-semibold text-[#0F1217]">
                {field.name} (cm){field.required && <span className="text-[#DC2626]"> *</span>}
              </label>
              <input
                id={id}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={values[field.name] ?? ''}
                onChange={(e) => change(field.name, e.target.value)}
                disabled={saving}
                required={field.required}
                aria-invalid={Boolean(error)}
                aria-describedby={`${id}-hint`}
                className={[
                  'h-10 w-full rounded-lg border bg-white px-3 text-sm text-[#0F1217] focus:border-[#0F1217] focus:outline-none',
                  error ? 'border-[#DC2626]' : 'border-[#E2E6EB]',
                ].join(' ')}
              />
              <span
                id={`${id}-hint`}
                className={`text-[11px] ${error ? 'text-[#DC2626]' : 'text-[#5E6773]'}`}
              >
                {error || field.hint}
              </span>
            </div>
          );
        })}
      </div>

      <Button type="submit" fullWidth isLoading={saving}>
        {label} {registered ? '수정하기' : '저장하기'}
      </Button>
      {message && (
        <p
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`text-xs ${message.type === 'error' ? 'text-[#DC2626]' : 'text-[#15803D]'}`}
        >
          {message.text}
        </p>
      )}
    </form>
  );
}
