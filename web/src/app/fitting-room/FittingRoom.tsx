'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { KINDS, KindTabs, type BoardKind } from '@/app/ai-fitting/KindTabs';
import { CodiBoard, type BoardPiece } from '@/components/fitting/CodiBoard';
import { GarmentCard } from '@/components/fitting/GarmentCard';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { StateView } from '@/components/ui/StateView';
import { autoSpots, boardHeight, boardSummary, fromLook, toLookItems, type Spot } from '@/lib/fitting/board';
import { cutPhoto, preparePhoto, type PhotoState } from '@/lib/fitting/garment-image';
import {
  fromCart,
  fromCloset,
  initialWorn,
  photoOverrides,
  type CartEntry,
  type ClosetEntry,
  type RoomItem,
} from '@/lib/fitting/room-items';
import type { References } from '@/lib/fitting/size-advice';
import type { ReferenceGarment } from '../../../../shared/types.ts';
import { LOOK_NAME_MAX_LENGTH } from '@/lib/looks/looks';
import { LookCards, type SavedLook } from './LookCards';

const LOADING: PhotoState = { status: 'loading' };
// 사진 처리가 무거워서 한 번에 세 벌씩 준비한다
const WORKERS = 3;
// 배경을 못 지운 상품 사진 카드의 가로/세로와 보드에서의 높이(%)
const CARD = { ratio: 4 / 5, height: 36 };

type Source = RoomItem['source'];
type ClosetState = 'ready' | 'notYet' | 'error';

interface Room {
  items: RoomItem[];
  looks: SavedLook[];
  closet: ClosetState;
  references: References | null;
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

async function readReferences(res: Response): Promise<References | null> {
  const data = (await res.json().catch(() => null)) as { referenceGarments?: ReferenceGarment[] } | null;
  if (!data?.referenceGarments) return null;
  return Object.fromEntries(data.referenceGarments.map((g) => [g.category, g.measurements]));
}

async function loadRoom(): Promise<Room | 'unauthorized'> {
  const [cart, closet, looks, reference] = await Promise.all(
    ['/api/cart', '/api/closet', '/api/looks', '/api/reference-garments'].map((url) => fetch(url, { cache: 'no-store' })),
  );
  if (cart.status === 401) return 'unauthorized';
  if (!cart.ok) throw new Error('장바구니를 불러오지 못했어요.');

  const cartItems = ((await cart.json()) as { items: CartEntry[] }).items.map(fromCart);
  const closetItems = closet.ok ? ((await closet.json()) as { items: ClosetEntry[] }).items.map(fromCloset) : [];
  return {
    items: [...cartItems, ...closetItems],
    // 저장한 코디를 못 불러와도 보드는 쓸 수 있게 한다
    looks: looks.ok ? ((await looks.json()) as { looks: SavedLook[] }).looks : [],
    // 내 옷장 API(#23)가 아직 없으면 501이 온다
    closet: closet.ok ? 'ready' : closet.status === 501 ? 'notYet' : 'error',
    references: reference.ok ? await readReferences(reference) : null,
  };
}

async function errorFrom(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => null)) as { error?: string | { message?: string } } | null;
  return (typeof data?.error === 'string' ? data.error : data?.error?.message) ?? fallback;
}

export default function FittingRoom({ initialIds }: { initialIds: string }) {
  const [room, setRoom] = useState<Room | 'loading' | 'unauthorized' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Source>('cart');
  const [kind, setKind] = useState<BoardKind>('top');
  const boardTop = useRef<HTMLDivElement>(null);
  // 옷을 놓을 때의 주소. 같은 주소로 돌아온 것이면 다른 메뉴에 다녀온 것으로 본다
  const openedWith = useRef<string | null>(null);
  // 보드에 놓은 옷. 뒤에 있을수록 위에 겹쳐 보인다
  const [placedIds, setPlacedIds] = useState<string[]>([]);
  const [spots, setSpots] = useState<Record<string, Spot>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, PhotoState>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [lookName, setLookName] = useState('');
  const [savingLook, setSavingLook] = useState(false);
  const [deletingLookId, setDeletingLookId] = useState<string | null>(null);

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
      // 장바구니·옷장에서 골라 온 옷은 모두 놓고, 그냥 열면 종류마다 한 벌씩 놓는다
      const asked = initialIds.split(',').filter((id) => items.some((i) => i.id === id && i.images.length > 0));
      const placed = asked.length ? [...new Set(asked)] : initialWorn(items, items.filter((i) => i.images.length > 0).map((i) => i.id));
      const again = openedWith.current === initialIds;
      if (placed.length > 0) openedWith.current = initialIds;
      // 다른 메뉴에 다녀온 것이면 놓아둔 옷과 자리를 지키고, 장바구니에서 골라 온 옷 중 내린 것만 다시 놓는다
      setPlacedIds((prev) => {
        const kept = again ? prev.filter((id) => items.some((i) => i.id === id)) : [];
        return kept.length > 0 ? [...kept, ...placed.filter((id) => asked.includes(id) && !kept.includes(id))] : placed;
      });
      setSpots((prev) => ({ ...autoSpots(items.filter((i) => placed.includes(i.id))), ...(again ? prev : {}) }));
      // 보드에 놓은 옷부터 준비한다
      const queue = [...items].sort((a, b) => Number(placed.includes(b.id)) - Number(placed.includes(a.id)));
      const work = async () => {
        for (let item = queue.shift(); item && !stopped; item = queue.shift()) {
          const { id } = item;
          const photo = await preparePhoto(item);
          if (stopped) return;
          setPhotos((prev) => ({ ...prev, [id]: photo }));
        }
      };
      await Promise.all(Array.from({ length: WORKERS }, work));
    }

    void start();
    return () => {
      stopped = true;
    };
  }, [attempt, initialIds]);

  if (room === 'loading') {
    return <StateView type="loading" title="코디 보드를 준비하고 있어요" />;
  }
  if (room === 'unauthorized') {
    return (
      <StateView
        type="empty"
        title="로그인이 필요해요"
        description="로그인하면 담아 둔 옷을 펼쳐 놓고 코디해 볼 수 있어요."
        extra={
          <Link
            href={`/login?next=${encodeURIComponent('/fitting-room')}`}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0F1217] px-4 text-xs font-semibold text-white hover:bg-[#262C35]"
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
        title="코디 보드를 열지 못했어요"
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

  const placed = placedIds.flatMap((id) => items.find((i) => i.id === id) ?? []);
  const pieces = placed.flatMap((item): BoardPiece[] => {
    const photo = photoOf(item);
    if (photo.status === 'loading') return [];
    const size = sizeOf(item);
    // 배경을 못 지운 옷은 상품 사진을 카드처럼 놓는다
    const cut = photo.status === 'ready' ? photo.photo : null;
    return [
      {
        id: item.id,
        name: item.name,
        size,
        owned: item.source === 'closet',
        src: cut?.src ?? item.pickedImage ?? item.images[0],
        isCard: !cut,
        ratio: cut ? cut.width / cut.height : CARD.ratio,
        height: cut ? boardHeight(item, size, cut.width / cut.height) : CARD.height,
        spot: spots[item.id] ?? { x: 50, y: 50 },
      },
    ];
  });
  const preparing = pieces.length < placed.length;
  const summary = boardSummary(placed);

  const select = (id: string | null) => {
    setSelectedId(id);
    // 고른 옷을 맨 위로 올린다
    if (id) setPlacedIds((prev) => (prev.at(-1) === id ? prev : [...prev.filter((p) => p !== id), id]));
  };
  const place = (item: RoomItem) => {
    if (!placedIds.includes(item.id)) {
      setSpots((prev) => ({ ...prev, [item.id]: autoSpots([...placed, item])[item.id] }));
    }
    select(item.id);
  };
  const remove = (id: string) => {
    setPlacedIds((prev) => prev.filter((p) => p !== id));
    setSelectedId((prev) => (prev === id ? null : prev));
  };

  function openLook(look: SavedLook) {
    const { ids, sizes: lookSizes, missing } = fromLook(look.items, items);
    const usable = ids.filter((id) => items.some((i) => i.id === id && i.images.length > 0));
    const hidden = missing + ids.length - usable.length;
    setPlacedIds(usable);
    setSpots(autoSpots(items.filter((i) => usable.includes(i.id))));
    setSizes((prev) => ({ ...prev, ...lookSizes }));
    setSelectedId(null);
    setNotice(
      hidden
        ? `"${look.name}" 코디에서 ${hidden}벌은 지웠거나 사진이 없어서 놓지 못했어요.`
        : `"${look.name}" 코디를 펼쳤어요.`,
    );
  }

  async function saveLook(e: FormEvent) {
    e.preventDefault();
    setSavingLook(true);
    setNotice('');
    try {
      const res = await fetch('/api/looks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: lookName, items: toLookItems(placed, sizeOf) }),
      });
      if (!res.ok) throw new Error(await errorFrom(res, '코디를 저장하지 못했어요.'));
      const { look } = (await res.json()) as { look: SavedLook };
      setRoom((prev) => (typeof prev === 'string' ? prev : { ...prev, looks: [look, ...prev.looks] }));
      setLookName('');
      setNotice(`"${look.name}" 코디를 저장했어요.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '코디를 저장하지 못했어요.');
    } finally {
      setSavingLook(false);
    }
  }

  async function deleteLook(look: SavedLook) {
    if (!window.confirm(`"${look.name}" 코디를 지울까요?`)) return;
    setDeletingLookId(look.id);
    setNotice('');
    try {
      const res = await fetch(`/api/looks/${look.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await errorFrom(res, '코디를 지우지 못했어요.'));
      setRoom((prev) =>
        typeof prev === 'string' ? prev : { ...prev, looks: prev.looks.filter((l) => l.id !== look.id) },
      );
      setNotice(`"${look.name}" 코디를 지웠어요.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '코디를 지우지 못했어요.');
    } finally {
      setDeletingLookId(null);
    }
  }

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
    const before = photoOf(item);
    setNotice('');
    setPhotos((prev) => ({ ...prev, [item.id]: LOADING }));
    let photo: PhotoState;
    try {
      photo = { status: 'ready', photo: await cutPhoto(src) };
    } catch (e) {
      setPhotos((prev) => ({ ...prev, [item.id]: before }));
      setNotice(e instanceof Error ? e.message : '사진을 준비하지 못했어요.');
      return;
    }
    setPhotos((prev) => ({ ...prev, [item.id]: photo }));
    // 사진을 고른 옷은 바로 보드에 놓는다
    place(item);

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

  const listed = items.filter((i) => i.source === tab);
  // 가방·신발은 있을 때만 '기타' 칸을 보여 준다
  const kinds: BoardKind[] = listed.some((i) => !i.category) ? [...KINDS, 'etc'] : KINDS;
  const activeKind = kinds.includes(kind) ? kind : 'top';
  const shown = listed.filter((i) => (i.category ?? 'etc') === activeKind);
  const back = `/fitting-room${placedIds.length ? `?items=${placedIds.join(',')}` : ''}`;
  const tabs: { key: Source; label: string }[] = [
    { key: 'cart', label: `장바구니 ${items.filter((i) => i.source === 'cart').length}` },
    { key: 'closet', label: `옷장 ${items.filter((i) => i.source === 'closet').length}` },
  ];

  return (
    <div className="flex flex-col md:grid md:grid-cols-[1.15fr_1fr] md:items-start md:gap-10">
      {/* 넓은 화면에서는 옷 목록을 내려도 보드가 따라온다. 화면보다 길면 안에서 내려서 저장한 코디까지 본다 */}
      <section className="contents md:sticky md:block md:top-[calc(var(--site-nav-height,0px)+1.5rem)] md:max-h-[calc(100svh-var(--site-nav-height,0px)-3rem)] md:overflow-y-auto">
        <div ref={boardTop} className="relative scroll-mt-[calc(var(--site-nav-height,0px)+1rem)]">
          <CodiBoard
            pieces={pieces}
            selectedId={selectedId}
            onSelect={select}
            onMove={(id, spot) => setSpots((prev) => ({ ...prev, [id]: spot }))}
            onRemove={remove}
          />
          {placed.length === 0 && (
            <p className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-[#5E6773]">
              목록에서 옷을 눌러 보드에 올려 보세요
            </p>
          )}
          {preparing && <p className="absolute left-0 top-0 z-50 bg-white px-3 py-1 text-xs text-[#5E6773]">옷 준비 중…</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6EB] py-3">
          <div>
            <p className="text-xs text-[#5E6773]">
              새로 살 옷 {summary.buying}벌 · 가진 옷 {summary.owned}벌
            </p>
            <p className="text-lg font-bold text-[#0F1217]">
              {summary.total.toLocaleString('ko-KR')}원
              {placed.some((i) => i.source === 'cart' && !i.price) && (
                <span className="ml-1.5 text-xs font-normal text-[#5E6773]">(가격을 모르는 옷 제외)</span>
              )}
            </p>
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" disabled={!placed.length} onClick={() => setSpots(autoSpots(placed))}>
              자동 정렬
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!placed.length}
              onClick={() => {
                setPlacedIds([]);
                setSelectedId(null);
              }}
            >
              모두 내리기
            </Button>
          </div>
        </div>

        <form onSubmit={(e) => void saveLook(e)} className="mt-3 flex gap-1.5">
          <input
            value={lookName}
            onChange={(e) => setLookName(e.target.value)}
            maxLength={LOOK_NAME_MAX_LENGTH}
            aria-label="코디 이름"
            placeholder="코디 이름 (예: 출근룩)"
            className="h-10 min-w-0 flex-1 border border-[#E2E6EB] px-3 text-sm text-[#0F1217] placeholder:text-[#939BA6]"
          />
          <Button type="submit" variant="outline" disabled={savingLook || !placed.length || !lookName.trim()}>
            코디 저장
          </Button>
        </form>
        <p role="status" className="mt-2 text-xs font-semibold text-[#0F1217] empty:hidden">
          {notice}
        </p>

        <Link
          href={placedIds.length ? `/ai-fitting?items=${encodeURIComponent(placedIds.join(','))}` : '/ai-fitting'}
          className="mt-4 flex items-center justify-between gap-3 bg-[#0F1217] px-5 py-4 text-white hover:bg-[#262C35]"
        >
          <span className="text-sm font-semibold">AI 피팅에서 입어 보기</span>
          <Icon name="arrowRight" size={18} />
        </Link>
        {placed.some((i) => i.source === 'cart' && sizeOf(i) !== i.savedSize) && (
          <p className="mt-2 text-xs text-[#5E6773]">AI 피팅은 장바구니에 담은 사이즈로 입혀요. 사이즈를 바꿨다면 ‘장바구니도 이 사이즈로’를 먼저 눌러 주세요.</p>
        )}

        {/* 휴대폰에서는 보드 다음에 바로 옷을 고르게 저장한 코디를 맨 아래로 보낸다 */}
        {room.looks.length > 0 && (
          <div className="order-last md:order-none">
            <LookCards
              looks={room.looks}
              items={items}
              deletingId={deletingLookId}
              onOpen={(look) => {
                openLook(look);
                // 휴대폰에서는 보드가 한참 위에 있어서 펼친 코디가 보이게 올려 준다
                if (!window.matchMedia('(min-width: 768px)').matches) boardTop.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              onDelete={(look) => void deleteLook(look)}
            />
          </div>
        )}
      </section>

      <section className="mt-8 md:mt-0">
        <div className="mb-4 flex items-baseline gap-2 text-[#0F1217]">
          <h2 className="text-lg font-semibold">옷 고르기</h2>
        </div>

        <div role="group" aria-label="옷 목록 고르기" className="mb-4 flex gap-1.5">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`h-9 px-4 text-sm ${
                tab === key ? 'bg-[#0F1217] font-semibold text-white' : 'bg-[#EFF2F5] text-[#5E6773] hover:text-[#0F1217]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {listed.length > 0 && (
          <div className="mb-4">
            <KindTabs kinds={kinds} items={listed} worn={placedIds} active={activeKind} onPick={setKind} wornLabel="올린 옷" />
          </div>
        )}

        {shown.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {shown.map((item) => (
              <GarmentCard
                key={item.id}
                item={item}
                photo={photoOf(item)}
                placed={placedIds.includes(item.id)}
                size={sizeOf(item)}
                saving={savingId === item.id}
                references={room.references}
                fixHref={`/cart/${item.id}/fix?back=${encodeURIComponent(back)}`}
                onToggle={() => (placedIds.includes(item.id) ? remove(item.id) : place(item))}
                onSize={(size) => setSizes((prev) => ({ ...prev, [item.id]: size }))}
                onSaveSize={() => void saveSize(item)}
                onPickPhoto={(src) => void pickPhoto(item, src)}
                onRetry={() => void retryPhoto(item)}
              />
            ))}
          </ul>
        ) : listed.length > 0 ? (
          <p className="py-10 text-center text-sm text-[#5E6773]">이 종류의 옷이 아직 없어요.</p>
        ) : tab === 'cart' ? (
          <StateView
            type="empty"
            title="아직 담은 옷이 없어요"
            description="무신사나 29CM 옷을 먼저 담아 주세요."
          />
        ) : room.closet === 'ready' ? (
          <StateView type="empty" title="옷장이 비어 있어요" />
        ) : room.closet === 'notYet' ? (
          <StateView type="empty" title="옷장은 준비 중이에요" />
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
