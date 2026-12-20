'use client';

import { PageHeader } from '@/components/ui/PageHeader';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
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
type CategoryFilter = 'all' | 'top' | 'bottom' | 'outer' | 'other';

const CATEGORY_LABEL: Record<Exclude<CategoryFilter, 'all'>, string> = {
  top: '상의',
  bottom: '하의',
  outer: '아우터',
  other: '기타',
};

function isDisplayableUrl(path: string | null): path is string {
  return Boolean(
    path && (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/'))
  );
}

export default function CartPage() {
  const [items, setItems] = useState<CartItemWithProduct[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shopFilter, setShopFilter] = useState<ShopFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [status, setStatus] = useState<'loading' | 'ready' | 'unauthorized' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [movedName, setMovedName] = useState('');
  const known = useRef<Set<string> | null>(null);

  const fetchCart = useCallback(async () => {
    try {
      const res = await fetch('/api/cart', { cache: 'no-store' });

      if (res.status === 401) {
        setStatus('unauthorized');
        return;
      }

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errData?.error ?? '장바구니를 불러오지 못했어요.');
      }

      const data = (await res.json()) as CartResponse;
      setItems(data.items);
      // 처음에는 모두 고르고, 다른 메뉴에 다녀왔을 때는 고른 것을 그대로 둔다 (새로 담은 옷은 고른다)
      const before = known.current;
      const ids = data.items.map((item) => item.id);
      setSelectedIds((prev) => (before ? ids.filter((id) => prev.includes(id) || !before.has(id)) : ids));
      known.current = new Set(ids);
      setStatus('ready');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '알 수 없는 오류가 발생했어요.'
      );
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    // 처음 상태가 이미 'loading'이라 여기서 다시 바꾸지 않는다
    void (async () => {
      await fetchCart();
    })();
  }, [fetchCart]);

  const retry = () => {
    setStatus('loading');
    setErrorMessage('');
    void fetchCart();
  };

  const categoryOf = useCallback(
    (item: CartItemWithProduct) =>
      effectiveItem({ selected_size: item.selected_size, overrides: item.overrides }, item.product).category,
    []
  );

  const filteredItems = useMemo(
    () =>
      items.filter(
        (item) =>
          (shopFilter === 'all' || item.product.shop === shopFilter) &&
          (categoryFilter === 'all' || categoryOf(item) === categoryFilter)
      ),
    [items, shopFilter, categoryFilter, categoryOf]
  );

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
        throw new Error(errData?.error ?? '사이즈 변경에 실패했어요.');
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
      alert(err instanceof Error ? err.message : '사이즈 변경 중 오류가 발생했어요.');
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
        throw new Error(errData?.error ?? '삭제에 실패했어요.');
      }

      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => prev.filter((itemId) => itemId !== id));
    } catch (err) {
      alert(err instanceof Error ? err.message : '삭제 중 오류가 발생했어요.');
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
        throw new Error(errData?.error ?? '옷장으로 옮기지 못했어요.');
      }

      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => prev.filter((itemId) => itemId !== id));
      setMovedName(name);
    } catch (err) {
      alert(err instanceof Error ? err.message : '옷장으로 옮기는 중 오류가 발생했어요.');
    } finally {
      setBusyId(null);
    }
  };

  const boardHref =
    selectedIds.length > 0
      ? `/fitting-room?items=${encodeURIComponent(selectedIds.join(','))}`
      : '/fitting-room';

  const countBy = (pick: (item: CartItemWithProduct) => boolean) => items.filter(pick).length;
  const categoryTabs: { key: CategoryFilter; label: string; count: number }[] = [
    { key: 'all', label: '전체', count: items.length },
    ...(Object.keys(CATEGORY_LABEL) as Exclude<CategoryFilter, 'all'>[]).map((key) => ({
      key,
      label: CATEGORY_LABEL[key],
      count: countBy((item) => categoryOf(item) === key),
    })),
  ];
  const shopTabs: { key: ShopFilter; label: string; count: number }[] = [
    { key: 'all', label: '모든 쇼핑몰', count: items.length },
    { key: 'musinsa', label: '무신사', count: countBy((item) => item.product.shop === 'musinsa') },
    { key: '29cm', label: '29CM', count: countBy((item) => item.product.shop === '29cm') },
  ];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col px-4 pb-6 pt-8 sm:px-8">
      <PageHeader
        label="Musinsa · 29CM"
        word="Cart"
        title="장바구니"
        count={items.length}
        actions={
          <>
          <Link
            href="/add"
            className="inline-flex h-10 items-center gap-1.5 border border-[#E2E6EB] px-4 text-sm font-medium text-[#0F1217] hover:bg-[#F3F5F8]"
          >
            <Icon name="plus" size={16} /> 링크로 담기
          </Link>
          <Link
            href="/closet"
            className="inline-flex h-10 items-center gap-1.5 border border-[#E2E6EB] px-4 text-sm font-medium text-[#0F1217] hover:bg-[#F3F5F8]"
          >
            <Icon name="hanger" size={16} /> 옷장
          </Link>
          </>
        }
      />

      <div role="status">
        {movedName && (
          <p className="mb-6 bg-[#EFF2F5] px-5 py-3 text-sm text-[#0F1217]">
            옷장으로 옮겼어요: {movedName}{' '}
            <Link href="/closet" className="font-semibold underline underline-offset-2">
              옷장 보기
            </Link>
          </p>
        )}
      </div>

      {status === 'loading' && (
        <StateView type="loading" title="장바구니를 불러오는 중이에요" />
      )}

      {status === 'unauthorized' && (
        <StateView
          type="empty"
          title="로그인이 필요해요"
          description="로그인하면 담은 옷을 볼 수 있어요."
          extra={
            <Link
              href="/login?next=%2Fcart"
              className="inline-flex h-10 items-center justify-center bg-[#0F1217] px-5 text-sm font-semibold text-white hover:bg-[#2D333C]"
            >
              로그인하러 가기
            </Link>
          }
        />
      )}

      {status === 'error' && (
        <StateView
          type="error"
          title="장바구니를 불러오지 못했어요"
          description={errorMessage}
          actionLabel="다시 시도"
          onAction={retry}
        />
      )}

      {status === 'ready' && items.length === 0 && (
        <StateView
          type="empty"
          title="아직 담은 옷이 없어요"
          description="무신사나 29CM 상품 링크로 담을 수 있어요."
          extra={
            <Link
              href="/add"
              className="inline-flex h-10 items-center justify-center bg-[#0F1217] px-5 text-sm font-semibold text-white hover:bg-[#2D333C]"
            >
              링크로 담기
            </Link>
          }
        />
      )}

      {status === 'ready' && items.length > 0 && (
        <div className="flex flex-col gap-8 md:flex-row">
          <aside className="md:w-48 md:shrink-0">
            <p className="mb-3 hidden text-base font-semibold text-[#0F1217] md:block">카테고리</p>
            <FilterList tabs={categoryTabs} value={categoryFilter} onChange={setCategoryFilter} />
            <p className="mb-3 mt-6 hidden text-base font-semibold text-[#0F1217] md:block">쇼핑몰</p>
            <div className="mt-2 md:mt-0">
              <FilterList tabs={shopTabs} value={shopFilter} onChange={setShopFilter} />
            </div>
            <button
              type="button"
              onClick={toggleSelectAll}
              className="mt-4 block text-sm text-[#6E7783] underline underline-offset-2 hover:text-[#0F1217]"
            >
              {allFilteredSelected ? '모두 선택 해제' : '모두 선택'}
            </button>
          </aside>

          <div className="min-w-0 flex-1">
            {filteredItems.length === 0 ? (
              <StateView
                type="empty"
                title="조건에 맞는 옷이 없어요"
                description="다른 카테고리나 쇼핑몰을 골라 보세요."
                actionLabel="전체 보기"
                onAction={() => {
                  setShopFilter('all');
                  setCategoryFilter('all');
                }}
              />
            ) : (
              <section className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3">
                {filteredItems.map((item) => {
                  const effective = effectiveItem(
                    { selected_size: item.selected_size, overrides: item.overrides },
                    item.product
                  );
                  const needsFix = item.needs_fix.length > 0 ? item.needs_fix : effective.needsFix;
                  const missingText = needsFix.map((field) => FIX_LABELS[field]).join(', ');
                  const sizeOptions = Array.from(
                    new Set([item.selected_size, ...item.product.options].filter(Boolean))
                  );
                  const isBusy = busyId === item.id;
                  const displayImage = isDisplayableUrl(item.product.cutout_image_path)
                    ? item.product.cutout_image_path
                    : effective.image;

                  return (
                    <ProductCard
                      key={item.id}
                      mall={item.product.shop}
                      brand={[effective.brand, item.overrides.color].filter(Boolean).join(' · ')}
                      name={effective.name}
                      price={item.product.price}
                      imageUrl={displayImage}
                      tag={CATEGORY_LABEL[effective.category]}
                      isSelected={selectedIds.includes(item.id)}
                      onSelect={() => toggleSelect(item.id)}
                      notice={
                        needsFix.length > 0 ? (
                          <Link
                            href={`/cart/${item.id}/fix?back=/cart`}
                            title={`보완 필요: ${missingText}`}
                            className="flex h-8 items-center justify-center bg-white/95 text-xs font-semibold text-[#DC2626] hover:bg-white"
                          >
                            정보 채우기 ({needsFix.length})
                          </Link>
                        ) : undefined
                      }
                      meta={
                        <div className="flex items-center justify-between gap-2">
                          <label className="sr-only" htmlFor={`size-${item.id}`}>
                            사이즈 선택
                          </label>
                          <select
                            id={`size-${item.id}`}
                            value={item.selected_size}
                            disabled={isBusy || sizeOptions.length === 0}
                            onChange={(e) => void handleSizeChange(item.id, e.target.value)}
                            className="h-8 min-w-0 border border-[#E2E6EB] bg-white px-3 text-xs font-medium text-[#0F1217] disabled:opacity-50"
                          >
                            {sizeOptions.length === 0 ? (
                              <option value="">사이즈 없음</option>
                            ) : (
                              <>
                                {/* 아직 안 골랐으면 첫 사이즈를 고른 것처럼 보이지 않게 */}
                                {!item.selected_size && (
                                  <option value="" disabled>
                                    사이즈 선택
                                  </option>
                                )}
                                {sizeOptions.map((size) => (
                                  <option key={size} value={size}>
                                    {size}
                                  </option>
                                ))}
                              </>
                            )}
                          </select>
                          <div className="flex items-center">
                            <a
                              href={item.product.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="쇼핑몰에서 보기"
                              title="쇼핑몰에서 보기"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6E7783] hover:bg-[#EFF2F5] hover:text-[#0F1217]"
                            >
                              <Icon name="arrowUpRight" size={16} />
                            </a>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(item.id)}
                              aria-label="장바구니에서 삭제"
                              title="삭제"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6E7783] hover:bg-[#EFF2F5] hover:text-[#0F1217] disabled:opacity-50"
                            >
                              <Icon name="close" size={16} />
                            </button>
                          </div>
                        </div>
                      }
                      actions={
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleBought(item.id, effective.name)}
                            className="h-9 flex-1 border border-[#E2E6EB] text-xs font-semibold text-[#0F1217] hover:bg-[#F3F5F8] disabled:opacity-50"
                          >
                            옷장에 넣기
                          </button>
                          <Link
                            href={`/fitting-room?items=${encodeURIComponent(item.id)}`}
                            className="inline-flex h-9 flex-1 items-center justify-center bg-[#0F1217] text-xs font-semibold text-white hover:bg-[#2D333C]"
                          >
                            코디하기
                          </Link>
                        </>
                      }
                    />
                  );
                })}
              </section>
            )}
          </div>
        </div>
      )}

      {/* 총액 바: 화면 아래에 붙어 있다가, 목록이 끝나면 함께 올라가서 바닥글을 가리지 않는다 */}
      {status === 'ready' && items.length > 0 && (
        <div className="sticky bottom-0 z-30 -mx-1 mt-10 pb-3 sm:mx-0">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-4 rounded-2xl bg-[#151A21] py-3 pl-5 pr-3 text-white shadow-[0_8px_30px_rgba(0,0,0,0.18)]">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#A6ADB7]">
                고른 {selectedItems.length}벌 코디 총액
                {selectedItems.some((i) => !i.product.price) && ' (가격을 모르는 옷 제외)'}
              </p>
              <p className="text-lg font-bold">{selectedTotalPrice.toLocaleString('ko-KR')}원</p>
            </div>
            <Link
              href={boardHref}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 bg-white px-5 text-sm font-semibold text-[#0F1217] hover:bg-[#ECEFF3]"
            >
              {selectedItems.length}벌 코디하기 <Icon name="arrowRight" size={16} />
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}

function FilterList<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string; count: number }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <ul className="flex gap-1.5 overflow-x-auto md:flex-col md:gap-0.5 md:overflow-visible">
      {tabs.map((tab) => {
        const active = value === tab.key;
        return (
          <li key={tab.key} className="shrink-0">
            <button
              type="button"
              onClick={() => onChange(tab.key)}
              aria-pressed={active}
              className={[
                'flex h-9 w-full items-center justify-between gap-3 px-4 text-sm transition-colors md:rounded-lg md:px-3',
                active
                  ? 'bg-[#0F1217] font-semibold text-white md:bg-[#EFF2F5] md:text-[#0F1217]'
                  : 'bg-[#EFF2F5] text-[#5E6773] hover:text-[#0F1217] md:bg-transparent',
              ].join(' ')}
            >
              {tab.label}
              <span
                className={[
                  'rounded-md px-1.5 text-[11px] font-semibold',
                  active ? 'bg-white/20 md:bg-[#0F1217] md:text-white' : 'text-[#939BA6]',
                ].join(' ')}
              >
                {tab.count}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
