'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { ProductCard } from '@/components/ui/ProductCard';
import { StateView } from '@/components/ui/StateView';
import {
  FIX_LABELS,
  effectiveItem,
  type CartOverrides,
  type FixField,
  type RawSizeTable,
} from '@/lib/cart/effective';

interface CartProduct {
  id: string;
  shop: 'musinsa' | '29cm';
  shop_product_id: string;
  url: string;
  name: string;
  brand: string;
  price: number;
  images: string[];
  category: string;
  cutout_image_path: string | null;
  options: string[];
  size_table: RawSizeTable | null;
  info_status: 'pending' | 'ready';
}

interface CartItemWithProduct {
  id: string;
  product_id: string;
  selected_size: string;
  status: 'cart' | 'closet' | 'deleted';
  overrides: CartOverrides;
  needs_fix: FixField[];
  created_at: string;
  product: CartProduct;
}

interface CartResponse {
  items: CartItemWithProduct[];
  total_price: number;
}

type ShopFilter = 'all' | 'musinsa' | '29cm';

function isDisplayableUrl(path: string | null): path is string {
  return Boolean(
    path && (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/'))
  );
}

export default function CartPage() {
  const [items, setItems] = useState<CartItemWithProduct[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shopFilter, setShopFilter] = useState<ShopFilter>('all');
  const [status, setStatus] = useState<'loading' | 'ready' | 'unauthorized' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [movedName, setMovedName] = useState('');

  const fetchCart = useCallback(async () => {
    setStatus('loading');
    setErrorMessage('');

    try {
      const res = await fetch('/api/cart', { cache: 'no-store' });

      if (res.status === 401) {
        setStatus('unauthorized');
        return;
      }

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errData?.error ?? '장바구니를 불러오지 못했습니다.');
      }

      const data = (await res.json()) as CartResponse;
      setItems(data.items);
      setSelectedIds(data.items.map((item) => item.id));
      setStatus('ready');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.'
      );
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  const filteredItems = useMemo(() => {
    if (shopFilter === 'all') return items;
    return items.filter((item) => item.product.shop === shopFilter);
  }, [items, shopFilter]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds]
  );

  const selectedTotalPrice = useMemo(
    () =>
      selectedItems.reduce(
        (sum, item) => sum + (Number(item.product.price) || 0),
        0
      ),
    [selectedItems]
  );

  const allFilteredSelected =
    filteredItems.length > 0 &&
    filteredItems.every((item) => selectedIds.includes(item.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    const filteredIds = filteredItems.map((item) => item.id);
    if (allFilteredSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleSizeChange = async (id: string, nextSize: string) => {
    if (!nextSize) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/cart/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selected_size: nextSize }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errData?.error ?? '사이즈 변경에 실패했습니다.');
      }

      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextEffective = effectiveItem(
            { selected_size: nextSize, overrides: item.overrides },
            item.product
          );
          return {
            ...item,
            selected_size: nextSize,
            needs_fix: nextEffective.needsFix,
          };
        })
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : '사이즈 변경 중 오류가 발생했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/cart/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'deleted' }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errData?.error ?? '삭제에 실패했습니다.');
      }

      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => prev.filter((itemId) => itemId !== id));
    } catch (err) {
      alert(err instanceof Error ? err.message : '삭제 중 오류가 발생했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  // 산 옷은 상태만 바꿔서 실측표와 고른 사이즈를 그대로 두고 옷장으로 옮긴다 (#23)
  const handleBought = async (id: string, name: string) => {
    setBusyId(id);
    setMovedName('');
    try {
      const res = await fetch(`/api/cart/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'closet' }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errData?.error ?? '옷장으로 옮기지 못했습니다.');
      }

      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => prev.filter((itemId) => itemId !== id));
      setMovedName(name);
    } catch (err) {
      alert(err instanceof Error ? err.message : '옷장으로 옮기는 중 오류가 발생했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  const fittingRoomHref =
    selectedIds.length > 0
      ? `/fitting-room?items=${encodeURIComponent(selectedIds.join(','))}`
      : '/fitting-room';

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 pb-36 pt-6">
      <header className="mb-5 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">통합 장바구니</h1>
          <p className="mt-0.5 text-xs text-[#666666]">
            무신사·29CM에서 담은 옷을 모아 코디 총액과 사이즈를 확인하세요.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-[#F5F5F5] px-3 py-1 text-xs font-semibold text-[#111111]">
            {items.length}개
          </span>
          <Link
            href="/closet"
            className="rounded-lg border border-[#E5E5E5] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5]"
          >
            내 옷장
          </Link>
        </div>
      </header>

      <div role="status">
        {movedName && (
          <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            옷장으로 옮겼습니다: {movedName}{' '}
            <Link href="/closet" className="underline underline-offset-2">
              내 옷장 보기
            </Link>
          </p>
        )}
      </div>

      {status === 'loading' && (
        <StateView
          type="loading"
          title="장바구니를 불러오는 중입니다"
          description="담아둔 상품 정보를 확인하고 있습니다."
        />
      )}

      {status === 'unauthorized' && (
        <StateView
          type="empty"
          title="로그인이 필요합니다"
          description="로그인하면 무신사·29CM에서 담은 옷을 한곳에서 확인할 수 있습니다."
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
          title="장바구니를 불러오지 못했습니다"
          description={errorMessage}
          actionLabel="다시 시도"
          onAction={() => void fetchCart()}
        />
      )}

      {status === 'ready' && items.length === 0 && (
        <StateView
          type="empty"
          title="아직 담은 옷이 없습니다"
          description="무신사나 29CM 상품 페이지에서 확장 프로그램 담기 버튼을 눌러 옷을 추가해 보세요."
        />
      )}

      {status === 'ready' && items.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] pb-3">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: 'all', label: `전체 (${items.length})` },
                  {
                    key: 'musinsa',
                    label: `무신사 (${items.filter((i) => i.product.shop === 'musinsa').length})`,
                  },
                  {
                    key: '29cm',
                    label: `29CM (${items.filter((i) => i.product.shop === '29cm').length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setShopFilter(tab.key)}
                  className={[
                    'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    shopFilter === tab.key
                      ? 'bg-[#111111] text-white'
                      : 'bg-[#F5F5F5] text-[#666666] hover:bg-[#E5E5E5]',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleSelectAll}
              className="text-xs font-semibold text-[#666666] underline underline-offset-2 hover:text-[#111111]"
            >
              {allFilteredSelected ? '선택 해제' : '전체 선택'}
            </button>
          </div>

          {filteredItems.length === 0 ? (
            <StateView
              type="empty"
              title="선택한 쇼핑몰의 상품이 없습니다"
              description="다른 쇼핑몰 필터를 선택해 보세요."
              actionLabel="전체 보기"
              onAction={() => setShopFilter('all')}
            />
          ) : (
            <section className="flex flex-col gap-3">
              {filteredItems.map((item) => {
                const effective = effectiveItem(
                  { selected_size: item.selected_size, overrides: item.overrides },
                  item.product
                );
                const needsFix =
                  item.needs_fix.length > 0 ? item.needs_fix : effective.needsFix;
                const missingText = needsFix
                  .map((field) => FIX_LABELS[field])
                  .join(', ');

                const sizeOptions = Array.from(
                  new Set(
                    [item.selected_size, ...item.product.options].filter(Boolean)
                  )
                );
                const isBusy = busyId === item.id;
                const displayImage = isDisplayableUrl(item.product.cutout_image_path)
                  ? item.product.cutout_image_path
                  : effective.image;

                return (
                  <ProductCard
                    key={item.id}
                    mall={item.product.shop}
                    brand={effective.brand}
                    name={effective.name}
                    price={item.product.price}
                    imageUrl={displayImage}
                    selectedSize={effective.selectedSize || '미선택'}
                    isSelected={selectedIds.includes(item.id)}
                    onSelect={() => toggleSelect(item.id)}
                    actions={
                      <div className="flex w-full flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="sr-only" htmlFor={`size-${item.id}`}>
                            사이즈 선택
                          </label>
                          <select
                            id={`size-${item.id}`}
                            value={item.selected_size}
                            disabled={isBusy || sizeOptions.length === 0}
                            onChange={(e) =>
                              void handleSizeChange(item.id, e.target.value)
                            }
                            className="h-8 rounded-lg border border-[#E5E5E5] bg-white px-2 text-xs font-medium text-[#111111] disabled:opacity-50"
                          >
                            {sizeOptions.length === 0 ? (
                              <option value="">사이즈 없음</option>
                            ) : (
                              sizeOptions.map((size) => (
                                <option key={size} value={size}>
                                  {size}
                                </option>
                              ))
                            )}
                          </select>

                          {needsFix.length > 0 && (
                            <Link
                              href={`/cart/${item.id}/fix?back=/cart`}
                              title={`보완 필요: ${missingText}`}
                              className="inline-flex h-8 items-center rounded-lg border border-[#DC2626] bg-red-50 px-2.5 text-xs font-semibold text-[#DC2626] hover:bg-red-100"
                            >
                              정보 채우기
                            </Link>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <a
                            href={item.product.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center rounded-lg border border-[#E5E5E5] bg-white px-2.5 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5]"
                          >
                            쇼핑몰 이동
                          </a>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleBought(item.id, effective.name)}
                          >
                            샀어요
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => void handleDelete(item.id)}
                          >
                            삭제
                          </Button>
                        </div>
                      </div>
                    }
                  />
                );
              })}
            </section>
          )}
        </>
      )}

      {status === 'ready' && items.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-[#E5E5E5] bg-white/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5 px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#666666]">
                선택한 코디 총액 ({selectedItems.length}개)
              </span>
              <span className="text-base font-bold text-[#111111]">
                {selectedTotalPrice.toLocaleString('ko-KR')}원
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={fittingRoomHref}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2B2B2B]"
              >
                피팅룸에서 입어보기
              </Link>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}