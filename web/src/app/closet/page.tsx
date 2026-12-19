'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AddClothes } from '@/components/closet/AddClothes';
import { Button } from '@/components/ui/Button';
import { StateView } from '@/components/ui/StateView';
import { CATEGORY_LABELS, type ClosetCategory } from '@/lib/closet/closet';

interface ClosetEntry {
  id: string;
  source: 'purchased' | 'uploaded';
  category: ClosetCategory | 'other';
  name: string;
  brand: string | null;
  image_url: string | null;
  selected_size: string | null;
  measurements: Record<string, number> | null;
}

type Filter = 'all' | ClosetCategory;

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'top', label: CATEGORY_LABELS.top },
  { key: 'bottom', label: CATEGORY_LABELS.bottom },
  { key: 'outer', label: CATEGORY_LABELS.outer },
];

async function readError(res: Response, fallback: string) {
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  return data?.error ?? fallback;
}

// 로그인하지 않았으면 null
async function fetchCloset(): Promise<ClosetEntry[] | null> {
  const res = await fetch('/api/closet', { cache: 'no-store' });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(await readError(res, '옷장을 불러오지 못했습니다.'));
  return ((await res.json()) as { items: ClosetEntry[] }).items;
}

export default function ClosetPage() {
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'unauthorized' | 'error'
  >('loading');
  const [items, setItems] = useState<ClosetEntry[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(
    () =>
      fetchCloset()
        .then((next) => {
          if (next) setItems(next);
          setStatus(next ? 'ready' : 'unauthorized');
        })
        .catch((err: unknown) => {
          setError(
            err instanceof Error ? err.message : '옷장을 불러오지 못했습니다.',
          );
          setStatus('error');
        }),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (item: ClosetEntry, action: 'delete' | 'to-cart') => {
    setBusyId(item.id);
    setError('');
    setMessage('');
    try {
      const res =
        item.source === 'uploaded'
          ? await fetch(`/api/closet/${item.id}`, { method: 'DELETE' })
          : await fetch(`/api/cart/${item.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                status: action === 'to-cart' ? 'cart' : 'deleted',
              }),
            });
      if (!res.ok) throw new Error(await readError(res, '처리하지 못했습니다.'));
      setItems((prev) => prev.filter((other) => other.id !== item.id));
      setMessage(
        action === 'to-cart'
          ? '장바구니로 되돌렸습니다.'
          : '옷장에서 지웠습니다.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '처리하지 못했습니다.');
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  };

  const shown =
    filter === 'all' ? items : items.filter((item) => item.category === filter);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 pb-16 pt-6">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111111]">내 옷장</h1>
          <p className="mt-0.5 text-xs text-[#666666]">
            산 옷과 가진 옷을 모아 두고 장바구니 옷과 같이 입혀 보세요.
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
        <StateView type="loading" title="옷장을 불러오는 중입니다" />
      )}

      {status === 'unauthorized' && (
        <StateView
          type="empty"
          title="로그인이 필요합니다"
          description="로그인하면 산 옷과 내 옷 사진을 옷장에 모아 둘 수 있습니다."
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
          title="옷장을 불러오지 못했습니다"
          description={error}
          actionLabel="다시 시도"
          onAction={() => {
            setStatus('loading');
            setError('');
            void load();
          }}
        />
      )}

      {status === 'ready' && (
        <>
          {adding ? (
            <AddClothes
              onCancel={() => setAdding(false)}
              onAdded={() => {
                setAdding(false);
                setFilter('all');
                setError('');
                setMessage('옷장에 넣었습니다.');
                void load();
              }}
            />
          ) : (
            <Button
              className="mb-5 w-full"
              onClick={() => {
                setMessage('');
                setAdding(true);
              }}
            >
              내 옷 사진 등록
            </Button>
          )}

          <p
            role="status"
            className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 empty:hidden"
          >
            {message}
          </p>
          <p
            role="alert"
            className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626] empty:hidden"
          >
            {error}
          </p>

          {items.length === 0 ? (
            <StateView
              type="empty"
              title="아직 옷장이 비어 있습니다"
              description='가진 옷 사진을 등록하거나, 장바구니에서 "샀어요"를 눌러 옮겨 보세요.'
            />
          ) : (
            <>
              <div className="mb-4 flex gap-1.5">
                {FILTERS.map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                    className={[
                      'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                      filter === key
                        ? 'bg-[#111111] text-white'
                        : 'bg-[#F5F5F5] text-[#666666] hover:bg-[#E5E5E5]',
                    ].join(' ')}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {shown.length === 0 && (
                <StateView type="empty" title="이 종류의 옷이 없습니다" />
              )}

              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {shown.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#E5E5E5] bg-white"
                  >
                    <div className="aspect-[4/5] bg-[#F5F5F5]">
                      {item.image_url ? (
                        // 10분짜리 비공개 링크와 쇼핑몰 이미지라 next/image 최적화를 거치지 않는다
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          className={[
                            'h-full w-full',
                            item.source === 'uploaded'
                              ? 'object-contain p-2'
                              : 'object-cover',
                          ].join(' ')}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[#666666]">
                          이미지 없음
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-1 p-3">
                      <span className="truncate text-xs text-[#666666]">
                        {item.source === 'uploaded'
                          ? '직접 등록'
                          : (item.brand ?? '산 옷')}
                      </span>
                      <h2 className="line-clamp-2 text-sm font-medium text-[#111111]">
                        {item.name}
                      </h2>
                      <span className="text-xs text-[#666666]">
                        {item.source === 'purchased'
                          ? `사이즈 ${item.selected_size ?? '미선택'}`
                          : item.measurements
                            ? '실측 입력함'
                            : '기본 크기'}
                      </span>

                      <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                        {confirmId === item.id ? (
                          <>
                            <Button
                              size="sm"
                              variant="danger"
                              isLoading={busyId === item.id}
                              onClick={() => void run(item, 'delete')}
                            >
                              지우기
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              autoFocus
                              disabled={busyId === item.id}
                              onClick={() => setConfirmId(null)}
                            >
                              취소
                            </Button>
                          </>
                        ) : (
                          <>
                            {item.source === 'purchased' && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId !== null}
                                onClick={() => void run(item, 'to-cart')}
                              >
                                되돌리기
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busyId !== null}
                              aria-label={`${item.name} 삭제`}
                              onClick={() => setConfirmId(item.id)}
                            >
                              삭제
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </main>
  );
}
