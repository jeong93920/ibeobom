'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { makeBody, type BodyInput } from '@ibeobom/fitting';
import { FittingStage, type StageLayer } from '@/components/fitting/FittingStage';
import { GarmentCard } from '@/components/fitting/GarmentCard';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { StateView } from '@/components/ui/StateView';
import { cutPhoto, preparePhoto, type PhotoState } from '@/lib/fitting/garment-image';
import {
  fromCart,
  fromCloset,
  initialWorn,
  photoOverrides,
  toggleWorn,
  type CartEntry,
  type ClosetEntry,
  type RoomItem,
} from '@/lib/fitting/room-items';

const DEFAULT_BODY: BodyInput = { heightCm: 170, weightKg: 65, bodyType: 'normal' };
const LOADING: PhotoState = { status: 'loading' };
// 사진 처리가 무거워서 한 번에 세 벌씩 준비한다
const WORKERS = 3;

type Source = RoomItem['source'];
type ClosetState = 'ready' | 'notYet' | 'error';

interface ProfileResponse {
  profile: {
    height: number;
    weight: number;
    body_type: BodyInput['bodyType'];
    detail_measurements: { shoulder_cm?: number; waist_cm?: number } | null;
  } | null;
}

interface Room {
  items: RoomItem[];
  body: BodyInput | null;
  closet: ClosetState;
}

// 장바구니 옷 하나를 서버 값으로 다시 만든다. 못 받으면 null
async function reloadCartItem(id: string): Promise<RoomItem | null> {
  try {
    const res = await fetch('/api/cart', { cache: 'no-store' });
    if (!res.ok) return null;
    const entry = ((await res.json()) as { items: CartEntry[] }).items.find((e) => e.id === id);
    return entry ? fromCart(entry) : null;
  } catch {
    return null;
  }
}

async function loadRoom(): Promise<Room | 'unauthorized'> {
  const [cart, closet, profile] = await Promise.all(
    ['/api/cart', '/api/closet', '/api/body-profile'].map((url) => fetch(url, { cache: 'no-store' })),
  );
  if (cart.status === 401) return 'unauthorized';
  if (!cart.ok) throw new Error('장바구니를 불러오지 못했어요.');

  const cartItems = ((await cart.json()) as { items: CartEntry[] }).items.map(fromCart);
  const closetItems = closet.ok ? ((await closet.json()) as { items: ClosetEntry[] }).items.map(fromCloset) : [];
  const saved = profile.ok ? ((await profile.json()) as ProfileResponse).profile : null;
  return {
    items: [...cartItems, ...closetItems],
    body: saved && {
      heightCm: saved.height,
      weightKg: saved.weight,
      bodyType: saved.body_type,
      shoulderCm: saved.detail_measurements?.shoulder_cm,
      waistCircumferenceCm: saved.detail_measurements?.waist_cm,
    },
    // 내 옷장 API(#23)가 아직 없으면 501이 온다
    closet: closet.ok ? 'ready' : closet.status === 501 ? 'notYet' : 'error',
  };
}

function safeBody(input: BodyInput | null) {
  try {
    return makeBody(input ?? DEFAULT_BODY);
  } catch {
    return makeBody(DEFAULT_BODY);
  }
}

async function errorFrom(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => null)) as { error?: string | { message?: string } } | null;
  return (typeof data?.error === 'string' ? data.error : data?.error?.message) ?? fallback;
}

export default function FittingRoom({ initialIds }: { initialIds: string }) {
  const [room, setRoom] = useState<Room | 'loading' | 'unauthorized' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Source>('cart');
  const [wornIds, setWornIds] = useState<string[]>([]);
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, PhotoState>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let stopped = false;

    async function start() {
      let next: Room | 'unauthorized' | 'error';
      try {
        next = await loadRoom();
      } catch {
        next = 'error';
      }
      if (stopped) return;
      setRoom(next);
      if (typeof next === 'string') return;

      const { items } = next;
      const asked = initialIds.split(',');
      const worn = initialWorn(items, asked);
      setWornIds(worn);
      // 입고 시작하는 옷부터 준비한다
      const queue = [...items].sort((a, b) => Number(worn.includes(b.id)) - Number(worn.includes(a.id)));
      const failed = new Set<string>();
      const work = async () => {
        for (let item = queue.shift(); item && !stopped; item = queue.shift()) {
          const { id } = item;
          const photo = await preparePhoto(item);
          if (stopped) return;
          setPhotos((prev) => ({ ...prev, [id]: photo }));
          if (photo.status === 'ready') continue;
          // 사진이 없어 못 입히는 옷은 벗기고, 골라 온 옷 중 같은 종류의 다음 옷을 입힌다
          failed.add(id);
          const instead = initialWorn(items, asked.filter((a) => !failed.has(a))).find(
            (a) => items.find((i) => i.id === a)?.category === item.category,
          );
          setWornIds((prev) => (prev.includes(id) ? prev.flatMap((w) => (w !== id ? w : (instead ?? []))) : prev));
        }
      };
      await Promise.all(Array.from({ length: WORKERS }, work));
    }

    void start();
    return () => {
      stopped = true;
    };
  }, [attempt, initialIds]);

  const bodyInput = typeof room === 'string' ? null : room.body;
  const body = useMemo(() => safeBody(bodyInput), [bodyInput]);

  if (room === 'loading') {
    return <StateView type="loading" title="피팅룸을 준비하고 있어요" />;
  }
  if (room === 'unauthorized') {
    return (
      <StateView
        type="empty"
        title="로그인이 필요해요"
        description="로그인하면 담아 둔 옷을 마네킹에 입혀 볼 수 있어요."
        extra={
          <Link
            href={`/?next=${encodeURIComponent('/fitting-room')}`}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#2B2B2B]"
          >
            로그인하러 가기
          </Link>
        }
      />
    );
  }
  if (room === 'error') {
    return (
      <StateView
        type="error"
        title="피팅룸을 열지 못했어요"
        description="인터넷 연결을 확인하고 다시 시도해 주세요."
        actionLabel="다시 시도"
        onAction={() => {
          setRoom('loading');
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  const { items } = room;
  const sizeOf = (item: RoomItem) => sizes[item.id] ?? item.savedSize;
  const photoOf = (item: RoomItem) => photos[item.id] ?? LOADING;

  const worn = wornIds.flatMap((id): StageLayer[] => {
    const item = items.find((i) => i.id === id);
    const photo = item && photoOf(item);
    if (!item?.category || photo?.status !== 'ready') return [];
    const { src, width, height, measure } = photo.photo;
    return [
      {
        id,
        category: item.category,
        sizeTable: item.sizeTable,
        selectedSize: sizeOf(item),
        image: { width, height, measure },
        src,
        label: item.name,
      },
    ];
  });
  const preparing = wornIds.some((id) => (photos[id] ?? LOADING).status === 'loading');

  const updateItem = (id: string, change: Partial<RoomItem>) =>
    setRoom((prev) =>
      typeof prev === 'string'
        ? prev
        : { ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, ...change } : i)) },
    );

  async function saveSize(item: RoomItem) {
    const size = sizeOf(item);
    setSavingId(item.id);
    setNotice('');
    try {
      const res = await fetch(`/api/cart/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selected_size: size }),
      });
      if (!res.ok) throw new Error(await errorFrom(res, '사이즈를 바꾸지 못했어요.'));
      // 사이즈를 바꾸면 서버가 다른 사이즈의 직접 넣은 실측을 더 안 쓰므로, 이 옷만 다시 불러와 화면을 맞춘다
      updateItem(item.id, (await reloadCartItem(item.id)) ?? { savedSize: size, ownSize: null });
      setNotice(`장바구니 사이즈를 바꿨어요 (${size}).`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '사이즈를 바꾸지 못했어요.');
    } finally {
      setSavingId(null);
    }
  }

  async function pickPhoto(item: RoomItem, src: string) {
    if (!item.category) return;
    const before = photoOf(item);
    setNotice('');
    setPhotos((prev) => ({ ...prev, [item.id]: LOADING }));
    let photo: PhotoState;
    try {
      photo = { status: 'ready', photo: await cutPhoto(src, item.category) };
    } catch (e) {
      setPhotos((prev) => ({ ...prev, [item.id]: before }));
      setNotice(e instanceof Error ? e.message : '사진을 준비하지 못했어요.');
      return;
    }
    setPhotos((prev) => ({ ...prev, [item.id]: photo }));
    // 사진을 고른 옷은 바로 입힌다
    setWornIds((prev) => (prev.includes(item.id) ? prev : toggleWorn(items, prev, item.id)));

    if (item.source !== 'cart') return;
    const overrides = photoOverrides(item, item.savedSize, src);
    if (!overrides) {
      setNotice('직접 넣은 실측이 다른 사이즈 것이라 고른 사진은 저장하지 않았어요. 다음에 열면 다시 골라야 해요.');
      return;
    }
    const res = await fetch(`/api/cart/${item.id}/overrides`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ overrides }),
    }).catch(() => null);
    if (res?.ok) updateItem(item.id, { pickedImage: src, overrides: { ...item.overrides, imageUrl: src } });
    else setNotice('고른 사진을 저장하지 못했어요. 다음에 열면 다시 골라야 해요.');
  }

  async function retryPhoto(item: RoomItem) {
    setPhotos((prev) => ({ ...prev, [item.id]: LOADING }));
    const photo = await preparePhoto(item);
    setPhotos((prev) => ({ ...prev, [item.id]: photo }));
  }

  const shown = items.filter((i) => i.source === tab);
  const back = `/fitting-room${wornIds.length ? `?items=${wornIds.join(',')}` : ''}`;
  const tabs: { key: Source; label: string }[] = [
    { key: 'cart', label: `장바구니 ${items.filter((i) => i.source === 'cart').length}` },
    { key: 'closet', label: `내 옷장 ${items.filter((i) => i.source === 'closet').length}` },
  ];

  return (
    <div className="md:grid md:grid-cols-[1.15fr_1fr] md:items-start md:gap-10">
      {/* 좁은 화면에서는 마네킹이 위에 붙어 있고 옷 목록만 넘어간다 */}
      <section className="sticky top-[var(--site-nav-height,0px)] z-10 -mx-4 bg-white px-4 pb-3 md:mx-0 md:px-0">
        <div className="relative h-[44svh] min-h-64 rounded-[28px] bg-[#EFEFEF] p-3 md:h-[calc(100svh-var(--site-nav-height,0px)-12rem)] md:min-h-[520px]">
          <FittingStage body={body} worn={worn} />
          {preparing && (
            <p className="absolute left-4 top-4 rounded-full bg-white px-3 py-1 text-xs text-[#666666]">
              옷 준비 중…
            </p>
          )}
          {wornIds.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="absolute bottom-4 right-4"
              onClick={() => setWornIds([])}
            >
              모두 벗기
            </Button>
          )}
        </div>
      </section>

      <section>
        {!room.body && (
          <p className="mb-4 rounded-2xl bg-[#F5F5F5] px-4 py-3 text-sm leading-6 text-[#666666]">
            지금은 키 170cm 기본 마네킹이에요.{' '}
            <Link href="/body-profile" className="font-semibold text-[#111111] underline underline-offset-2">
              내 체형 넣기
            </Link>
          </p>
        )}

        <div className="mb-4 flex items-center gap-2 text-[#111111]">
          <Icon name="hanger" size={20} />
          <h2 className="text-lg font-semibold">옷걸이</h2>
          <span className="text-sm text-[#999999]">누르면 입혀요</span>
        </div>
        <div aria-hidden="true" className="mb-4 h-1.5 rounded-full bg-[#1A1A1A]" />

        <div role="group" aria-label="옷 목록 고르기" className="mb-4 flex gap-1.5">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`h-9 rounded-full px-4 text-sm ${
                tab === key ? 'bg-[#111111] font-semibold text-white' : 'bg-[#F2F2F2] text-[#666666] hover:text-[#111111]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p role="status" className="mb-3 text-xs font-semibold text-[#111111] empty:hidden">
          {notice}
        </p>

        {shown.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {shown.map((item) => (
              <GarmentCard
                key={item.id}
                item={item}
                photo={photoOf(item)}
                worn={wornIds.includes(item.id)}
                size={sizeOf(item)}
                saving={savingId === item.id}
                fixHref={`/cart/${item.id}/fix?back=${encodeURIComponent(back)}`}
                onToggle={() => setWornIds((prev) => toggleWorn(items, prev, item.id))}
                onSize={(size) => setSizes((prev) => ({ ...prev, [item.id]: size }))}
                onSaveSize={() => void saveSize(item)}
                onPickPhoto={(src) => void pickPhoto(item, src)}
                onRetry={() => void retryPhoto(item)}
              />
            ))}
          </ul>
        ) : tab === 'cart' ? (
          <StateView
            type="empty"
            title="아직 담은 옷이 없어요"
            description="무신사나 29CM에서 옷을 담으면 여기서 입혀 볼 수 있어요."
          />
        ) : room.closet === 'ready' ? (
          <StateView type="empty" title="옷장이 비어 있어요" description="가진 옷을 올리면 새 옷과 같이 입혀 볼 수 있어요." />
        ) : room.closet === 'notYet' ? (
          <StateView type="empty" title="내 옷장은 준비 중이에요" />
        ) : (
          <StateView
            type="error"
            title="옷장을 불러오지 못했어요"
            actionLabel="다시 시도"
            onAction={() => {
              setRoom('loading');
              setAttempt((n) => n + 1);
            }}
          />
        )}
      </section>
    </div>
  );
}
