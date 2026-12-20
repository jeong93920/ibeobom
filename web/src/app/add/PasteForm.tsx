'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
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
    <main className="mx-auto min-h-[calc(100svh-var(--site-nav-height))] w-full max-w-6xl px-4 pb-10 pt-8 sm:px-8">
      <PageHeader
        label="Paste a link"
        word="Add"
        title="링크로 옷 담기"
        description="무신사·29CM에서 복사한 상품 링크를 붙여넣어 주세요."
        actions={
          <Link href="/cart" className="inline-flex h-10 items-center border border-[#E2E6EB] px-4 text-sm font-semibold text-[#0F1217] hover:border-[#0F1217]">
            장바구니 보기
          </Link>
        }
      />

      <div className="flex flex-col gap-8 md:grid md:grid-cols-[3fr_2fr] md:items-start md:gap-12">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <button
            type="button"
            onClick={pasteFromClipboard}
            className="rounded-xl border border-slate-300 py-3 text-sm font-semibold"
          >
            복사한 링크 붙여넣기
          </button>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">상품 링크</span>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setAdded(null);
              }}
              rows={5}
              placeholder="https://www.musinsa.com/products/… 또는 앱 공유 문구 전체"
              className="resize-none rounded-xl border border-slate-300 p-3 text-sm"
            />
          </label>

          {text.trim() !== '' && (
            <p className={`text-sm ${check.ok ? 'text-slate-600' : 'text-red-600'}`}>
              {check.ok
                ? `${SHOP_LABELS[check.shop]} 상품`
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

        <div className="flex flex-col gap-6">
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
                    <Link href="/cart" className="mt-1 rounded-lg border border-slate-300 py-2 text-center font-semibold">
                      장바구니에서 보기
                    </Link>
                  </>
                )}
              </div>
            </section>
          )}

          <section className="bg-[#F3F4F8] p-5 text-sm leading-6 text-[#5E6773]">
            <h2 className="font-semibold text-[#0F1217]">휴대폰에서 담기</h2>
            <p className="mt-2">
              <b className="text-[#0F1217]">안드로이드</b> 크롬에서 이 사이트를 열고 메뉴(⋮) → 홈 화면에 추가 → 설치를 하면, 쇼핑몰 앱에서
              공유할 때 &quot;입어봄&quot;이 나와요.
            </p>
            <p className="mt-2">
              <b className="text-[#0F1217]">아이폰</b> 쇼핑몰 앱에서 링크를 복사해서 여기에 붙여넣어 주세요.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
