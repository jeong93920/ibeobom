'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FIX_LABELS, sameSize, type FixField } from '../../../../../../shared/effective-item.ts';
import {
  CATEGORY_LABELS,
  fromFieldValues,
  measurementFields,
  toFieldValues,
  type FixCategory,
} from '../../../../../../shared/fix-fields.ts';
import type { CartItemOverrides, ShopType } from '../../../../../../shared/types.ts';

export interface FixFormProps {
  cartItemId: string;
  back: string;
  product: {
    shop: ShopType;
    url: string;
    name: string;
    brand: string;
    category: 'top' | 'bottom' | 'outer' | 'other';
    images: string[];
    options: string[];
    pending: boolean;
    /** 쇼핑몰 실측표에 실측이 있는 사이즈 */
    sizesWithTable: string[];
  };
  initial: { overrides: CartItemOverrides; selectedSize: string; needsFix: FixField[] };
}

const SHOP_LABELS: Record<ShopType, string> = { musinsa: '무신사', '29cm': '29CM' };
const CATEGORIES: FixCategory[] = ['top', 'bottom', 'outer'];

function Section({ title, missing, children }: { title: string; missing?: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-slate-200 py-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        {title}
        {missing && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">비어 있음</span>}
      </h2>
      {children}
    </section>
  );
}

export default function FixForm({ cartItemId, back, product, initial }: FixFormProps) {
  const router = useRouter();
  const o = initial.overrides;
  const missing = new Set(initial.needsFix);

  const [name, setName] = useState(o.name ?? '');
  const [category, setCategory] = useState<FixCategory | ''>(
    o.category ?? (product.category === 'other' ? '' : product.category),
  );
  const [imageUrl, setImageUrl] = useState(o.imageUrl ?? product.images[0] ?? '');
  const [color, setColor] = useState(o.color ?? '');
  const [size, setSize] = useState(initial.selectedSize);
  // 저장된 실측은 그 실측을 넣은 사이즈가 지금 사이즈일 때만 입력칸에 채운다
  const savedForThisSize = sameSize(o.measurementsSize ?? '', initial.selectedSize);
  const [initialFields] = useState(() =>
    toFieldValues(category || 'top', savedForThisSize ? o.measurements : undefined),
  );
  const [values, setValues] = useState<Record<string, string>>(initialFields.values);
  // 입력칸에 없는 항목(다른 옷 종류의 항목 등)은 지우지 않고 저장할 때 같이 보낸다
  const [others, setOthers] = useState(initialFields.others);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // 사이즈 목록에서 다른 사이즈를 고르면 입력해 둔 실측을 비운다.
  // 그대로 두면 이전 사이즈 실측이 새 사이즈 실측으로 저장되어 쇼핑몰 실측표를 덮는다 (#64 리뷰)
  // 직접 입력하는 사이즈 칸은 사이즈 목록이 없을 때만 나오고, 그때는 덮을 쇼핑몰 실측표도 없어서 비우지 않는다
  function chooseSize(next: string) {
    if (!sameSize(next, size)) {
      setValues({});
      setOthers([]);
      setFieldErrors({});
    }
    setSize(next);
  }

  const hasShopTable = !!size && product.sizesWithTable.some((s) => sameSize(s, size));
  const shop = SHOP_LABELS[product.shop];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!category) {
      setError('옷 종류를 골라 주세요.');
      return;
    }

    // 쇼핑몰 실측표에 이 사이즈가 있고 아무것도 입력하지 않았으면 쇼핑몰 값을 그대로 쓴다
    const anyInput = Object.values(values).some((v) => v.trim());
    let measurements: CartItemOverrides['measurements'] = [];
    // 색상만 바꿀 때는 실측을 몰라도 저장할 수 있다 (AI 피팅은 실측이 없으면 보통 치수로 입힌다)
    const colorChanged = color.trim() !== (o.color ?? '');
    if (anyInput || (!hasShopTable && !colorChanged)) {
      const r = fromFieldValues(category, values);
      setFieldErrors(r.errors);
      if (Object.keys(r.errors).length) {
        setError('실측을 확인해 주세요.');
        return;
      }
      const names = new Set(r.measurements.map((m) => m.name));
      measurements = [...r.measurements, ...others.filter((m) => !names.has(m.name))];
    } else {
      setFieldErrors({});
      if (!hasShopTable) measurements = others;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/cart/${cartItemId}/overrides`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          overrides: {
            name: product.pending ? name : undefined,
            // 상품 종류와 같으면 굳이 저장하지 않는다
            category: category === product.category ? undefined : category,
            imageUrl: imageUrl && imageUrl !== product.images[0] ? imageUrl : undefined,
            color: color.trim() || undefined,
            measurements,
          },
          selectedSize: size,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? '저장하지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
        return;
      }
      router.push(back);
      router.refresh();
    } catch {
      setError('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');
    } finally {
      setSaving(false);
    }
  }

  const fields = measurementFields(category || 'top');

  return (
    <main className="mx-auto w-full max-w-lg p-5">
      <header className="flex flex-col gap-1 pb-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <p>정보 채우기</p>
          <Link href="/cart" className="underline">
            장바구니
          </Link>
        </div>
        <h1 className="text-lg font-semibold leading-snug">
          {product.brand && <span className="mr-1 text-slate-500">{product.brand}</span>}
          {product.pending ? name || product.name : product.name}
        </h1>
        <a href={product.url} target="_blank" rel="noreferrer" className="text-xs text-slate-500 underline">
          {shop}에서 상품 보기
        </a>
        {initial.needsFix.length > 0 && (
          <p className="mt-2 text-sm text-slate-700">
            비어 있는 정보: {initial.needsFix.map((f) => FIX_LABELS[f]).join(', ')}. 채우면 AI 피팅과 코디 보드에서 쓸 수 있어요.
          </p>
        )}
        {product.pending && product.shop === 'musinsa' && (
          <p className="mt-2 rounded bg-slate-100 p-3 text-xs leading-relaxed text-slate-700">
            PC 크롬에서 입어봄 확장 프로그램을 켜고 이 상품 페이지에서 <b>피팅룸에 담기</b>를 누르면 이름, 이미지,
            실측이 자동으로 채워져요.
          </p>
        )}
      </header>

      <form onSubmit={save} noValidate>
        {product.pending && (
          <Section title="상품 이름" missing={missing.has('name')}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder={`${shop} 상품 페이지에 있는 이름`}
              className="rounded border border-slate-300 px-3 py-2 text-sm"
            />
          </Section>
        )}

        <Section title="옷 종류" missing={missing.has('category')}>
          <div className="flex gap-2" role="radiogroup" aria-label="옷 종류">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={category === c}
                onClick={() => setCategory(c)}
                className={`flex-1 rounded border px-3 py-2 text-sm ${
                  category === c ? 'border-black bg-black text-white' : 'border-slate-300'
                }`}
              >
                {CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
        </Section>

        <Section title="입힐 이미지" missing={missing.has('image')}>
          {product.images.length ? (
            <>
              <p className="text-xs text-slate-500">입고 싶은 색의 사진을 고르면 그 색으로 입혀요. 옷만 찍힌 사진이 더 자연스러워요.</p>
              <div className="grid grid-cols-4 gap-2">
                {product.images.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => {
                      // 다른 사진을 고르면 그 사진의 색으로 입힌다. 전에 고른 색이 남아 있으면 사진 색을 덮으므로 지운다
                      if (src !== imageUrl) setColor('');
                      setImageUrl(src);
                    }}
                    aria-pressed={imageUrl === src}
                    aria-label={`이미지 ${i + 1}`}
                    className={`aspect-square overflow-hidden rounded border-2 ${
                      imageUrl === src ? 'border-black' : 'border-transparent'
                    }`}
                  >
                    {/* 쇼핑몰 이미지라 next/image 최적화 대상에 넣지 않는다 */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">아직 이 상품의 이미지를 가져오지 못했어요.</p>
          )}
        </Section>

        <Section title="색상">
          <p className="text-xs text-slate-500">
            위에 입고 싶은 색의 사진이 없을 때만 골라 주세요. AI가 사진 속 옷을 그 색으로 바꿔 입혀요. 비워 두거나 색 이름이 코드(예: CNGR)면 사진 속 색으로 입혀요. 그린, 라임, 민트처럼 초록에 가까운 색은 아직 잘 안 입혀질 수 있어요.
          </p>
          {o.colors?.length ? (
            <div className="flex flex-wrap gap-2">
              {o.colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={color === c}
                  onClick={() => setColor(color === c ? '' : c)}
                  className={`rounded border px-3 py-1.5 text-sm ${
                    color === c ? 'border-black bg-black text-white' : 'border-slate-300'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <input
              value={color}
              onChange={(e) => setColor(e.target.value)}
              maxLength={40}
              aria-label="색상"
              placeholder="예: 네이비"
              className="rounded border border-slate-300 px-3 py-2 text-sm"
            />
          )}
        </Section>

        <Section title="사이즈" missing={missing.has('size')}>
          {product.options.length ? (
            <div className="flex flex-wrap gap-2">
              {product.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={sameSize(opt, size)}
                  onClick={() => chooseSize(opt)}
                  className={`min-w-12 rounded border px-3 py-1.5 text-sm ${
                    sameSize(opt, size) ? 'border-black bg-black text-white' : 'border-slate-300'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <input
              value={size}
              onChange={(e) => setSize(e.target.value)}
              maxLength={20}
              placeholder="예: M, 95, 30"
              className="w-32 rounded border border-slate-300 px-3 py-2 text-sm"
            />
          )}
        </Section>

        <Section title={`실측${size ? ` (${size})` : ''}`} missing={missing.has('measurements') && !hasShopTable}>
          {!category ? (
            <p className="text-sm text-slate-500">옷 종류를 먼저 골라 주세요.</p>
          ) : (
            <>
              <p className="text-xs text-slate-500">
                {hasShopTable
                  ? `${shop} 실측표에 이 사이즈가 있어서 그대로 써요. 다르면 직접 입력하세요.`
                  : `${shop} 상품 페이지의 실측 사이즈 표에서 고른 사이즈 한 줄만 옮겨 적어 주세요. 단위는 cm예요.`}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {fields.map((f) => (
                  <label key={f.name} className="flex flex-col gap-1 text-sm">
                    <span>
                      {f.name}
                      {f.required && !hasShopTable && <span className="text-red-600"> *</span>}
                    </span>
                    <input
                      inputMode="decimal"
                      value={values[f.name] ?? ''}
                      onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                      aria-invalid={!!fieldErrors[f.name]}
                      className={`rounded border px-3 py-2 ${fieldErrors[f.name] ? 'border-red-500' : 'border-slate-300'}`}
                    />
                    <span className={`text-xs ${fieldErrors[f.name] ? 'text-red-600' : 'text-slate-400'}`}>
                      {fieldErrors[f.name] ?? f.hint}
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}
        </Section>

        {error && (
          <p role="alert" className="pb-3 text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2 border-t border-slate-200 pt-5">
          <button
            type="button"
            onClick={() => router.push(back)}
            className="flex-1 rounded border border-slate-300 px-4 py-2.5 text-sm"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded bg-black px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? '저장 중…' : '저장'}
          </button>
        </div>
      </form>
    </main>
  );
}
