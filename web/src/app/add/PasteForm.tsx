'use client';

import { useState } from 'react';
import Link from 'next/link';
import { checkPastedText } from '../../../../server/parser/paste.ts';
import { effectiveItem, FIX_LABELS } from '../../../../shared/effective-item.ts';
import type { Product, ShopType } from '../../../../shared/types.ts';

const SHOP_LABELS: Record<ShopType, string> = { musinsa: '무신사', '29cm': '29CM' };

type Added = {
  cartItemId: string;
  name: string;
  brand: string;
  shop: ShopType;
  image: string | null;
  missing: string[];
  again: boolean;
};

export default function PasteForm({ initialText }: { initialText: string }) {
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [added, setAdded] = useState<Added | null>(null);

  const check = checkPastedText(text);

  async function pasteFromClipboard() {
    setError(null);
    setNotice(null);
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setNotice('복사한 내용이 없어요. 쇼핑몰 앱에서 공유하기 → 링크 복사를 먼저 해 주세요.');
        return;
      }
      setText(clip);
      setAdded(null);
    } catch {
      // 권한을 거절했거나 브라우저가 막은 경우
      setNotice('붙여넣기 권한이 없어요. 입력칸을 길게 눌러 직접 붙여넣어 주세요.');
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!check.ok || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/products/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message ?? '담지 못했어요. 잠시 뒤 다시 시도해 주세요.');
        return;
      }
      const product = data.product as Product;
      const eff = effectiveItem({ selected_size: data.cartItem.selected_size, overrides: data.cartItem.overrides ?? {} }, product);
      setAdded({
        cartItemId: data.cartItem.id,
        name: eff.name,
        brand: eff.brand,
        shop: product.shop,
        image: eff.image,
        missing: eff.needsFix.map((f) => FIX_LABELS[f]),
        again: res.status === 200,
      });
      setText('');
    } catch {
      setError('인터넷 연결을 확인하고 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100svh-var(--site-nav-height))] w-full max-w-lg flex-col gap-5 px-6 pb-10 pt-8">
      <header className="flex flex-col gap-1 border-b border-[#0F1217] pb-5">
        <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.32em] text-[#0F1217]">
          <span className="block h-px w-8 bg-[#0F1217]" />
          Paste a link
        </p>
        <p aria-hidden="true" className="mt-3 font-[family-name:var(--font-logo)] text-5xl font-black uppercase leading-[0.9] tracking-[-0.05em] text-[#0F1217]">
          Add
        </p>
        <div className="mt-2 flex items-center justify-between">
          <h1 className="text-sm font-semibold text-[#0F1217]">링크로 옷 담기</h1>
          <Link href="/cart" className="border-b border-[#0F1217] pb-0.5 text-xs font-semibold text-[#0F1217]">
            장바구니 보기
          </Link>
        </div>
        <p className="text-sm text-slate-500">
          무신사·29CM 앱에서 상품을 열고 <b>공유하기 → 링크 복사</b>를 한 뒤 붙여넣어 주세요.
        </p>
        <details className="text-sm text-slate-500">
          <summary className="cursor-pointer">안드로이드에서 공유하기로 바로 담기</summary>
          <p className="mt-1">
            크롬에서 이 사이트를 열고 <b>메뉴(⋮) → 홈 화면에 추가 → 설치</b>를 하면, 쇼핑몰 앱에서 공유할 때
            &quot;입어봄&quot;이 나와요. 아이폰은 링크를 복사해서 붙여넣어 주세요.
          </p>
        </details>
      </header>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <button
          type="button"
          onClick={pasteFromClipboard}
          className="rounded-xl border border-slate-300 py-3 text-sm font-semibold"
        >
          📋 복사한 링크 붙여넣기
        </button>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">상품 링크</span>
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAdded(null);
            }}
            rows={3}
            placeholder="https://www.musinsa.com/products/… 또는 앱 공유 문구 전체"
            className="resize-none rounded-xl border border-slate-300 p-3 text-sm"
          />
        </label>

        {text.trim() !== '' && (
          <p className={`text-sm ${check.ok ? 'text-slate-600' : 'text-red-600'}`}>
            {check.ok
              ? `${SHOP_LABELS[check.shop]} ${check.productId ? `상품 ${check.productId}` : '공유 링크'}를 담아요.`
              : check.message}
          </p>
        )}
        {notice && <p className="text-sm text-amber-700">{notice}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={!check.ok || busy}
          className="rounded-xl bg-black py-3 text-sm font-semibold text-white disabled:bg-slate-300"
        >
          {busy ? '담는 중…' : '장바구니에 담기'}
        </button>
      </form>

      {added && (
        <section className="flex gap-3 rounded-xl border border-slate-200 p-4">
          {added.image ? (
            // 쇼핑몰 이미지 주소라 next/image 설정 없이 그대로 보여 준다
            // eslint-disable-next-line @next/next/no-img-element
            <img src={added.image} alt="" className="h-20 w-20 rounded-lg object-cover" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">
              사진 없음
            </div>
          )}
          <div className="flex flex-1 flex-col gap-1 text-sm">
            <p className="font-semibold">{added.again ? '이미 담겨 있어요' : '담았어요!'}</p>
            <p className="text-slate-600">
              {SHOP_LABELS[added.shop]}
              {added.brand && ` · ${added.brand}`} · {added.name}
            </p>
            {added.missing.length > 0 ? (
              <>
                <p className="text-amber-700">비어 있는 정보: {added.missing.join(', ')}</p>
                <Link
                  href={`/cart/${added.cartItemId}/fix?back=/add`}
                  className="mt-1 rounded-lg bg-black py-2 text-center font-semibold text-white"
                >
                  정보 채우기
                </Link>
              </>
            ) : (
              <>
                <p className="text-slate-500">다른 옷도 링크를 붙여넣어 담을 수 있어요.</p>
                <Link href="/cart" className="mt-1 rounded-lg border border-slate-300 py-2 text-center font-semibold">
                  장바구니에서 보기
                </Link>
              </>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
