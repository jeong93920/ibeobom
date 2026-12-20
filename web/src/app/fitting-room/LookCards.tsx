'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { lookFigure } from '@/lib/fitting/look-figure';
import type { RoomItem } from '@/lib/fitting/room-items';
import type { LookItem } from '@/lib/looks/looks';

export interface SavedLook {
  id: string;
  name: string;
  items: LookItem[];
}

interface Fit {
  mannequin: string;
  layers: Record<string, string>;
}

interface LookCardsProps {
  looks: SavedLook[];
  items: RoomItem[];
  deletingId: string | null;
  onOpen: (look: SavedLook) => void;
  onDelete: (look: SavedLook) => void;
}

/** 저장한 코디. 내 마네킹에 입힌 모습으로 보여 준다. 이미 입혀 둔 그림만 쓰고 AI를 부르지 않는다 */
export function LookCards({ looks, items, deletingId, onOpen, onDelete }: LookCardsProps) {
  const [fit, setFit] = useState<Fit | null>(null);

  useEffect(() => {
    let stopped = false;
    // 마네킹을 확정하지 않았거나 못 불러오면 옷 사진으로 보여 준다
    fetch('/api/fitting', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ({ confirmed: true } & Fit) | { confirmed: false } | null) => {
        if (!stopped && data?.confirmed) setFit(data);
      })
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, []);

  return (
    <section aria-label="저장한 코디" className="mt-6">
      <h2 className="mb-3 text-sm font-semibold text-[#0F1217]">
        저장한 코디 <span className="font-normal text-[#5E6773]">{looks.length}</span>
      </h2>
      <ul className="flex gap-3 overflow-x-auto pb-2">
        {looks.map((look) => {
          const { ids, urls, waiting } = lookFigure(look.items, items, fit?.layers ?? {});
          const photos = ids.flatMap((id) => {
            const item = items.find((i) => i.id === id);
            const src = item && (item.pickedImage ?? item.images[0]);
            return src ? [src] : [];
          });
          return (
            <li key={look.id} className="w-36 shrink-0">
              <button
                type="button"
                onClick={() => onOpen(look)}
                aria-label={`${look.name} 코디 펼치기`}
                className="relative block aspect-[3/4] w-full overflow-hidden bg-[#E3E3E3]"
              >
                {fit && urls.length > 0 ? (
                  <span
                    className="absolute inset-y-0 left-1/2 block h-full -translate-x-1/2"
                    style={{ aspectRatio: '768 / 1344', maskImage: 'linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)' }}
                  >
                    {[fit.mannequin, ...urls].map((src) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={src} src={src} alt="" className="absolute inset-0 h-full w-full" />
                    ))}
                  </span>
                ) : (
                  <span className={`grid h-full gap-px ${photos.length > 1 ? 'grid-cols-2' : ''}`}>
                    {photos.slice(0, 4).map((src, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={src} alt="" className="h-full min-h-0 w-full object-cover" />
                    ))}
                  </span>
                )}
                {fit && urls.length > 0 && waiting > 0 && (
                  <span className="absolute bottom-2 left-2 bg-white/90 px-2 py-0.5 text-[11px] text-[#0F1217]">{waiting}벌은 아직 안 입힘</span>
                )}
              </button>
              <div className="mt-1 flex items-center justify-between gap-1">
                <p className="min-w-0 truncate text-sm font-medium text-[#0F1217]">{look.name}</p>
                <button
                  type="button"
                  aria-label={`${look.name} 코디 지우기`}
                  disabled={deletingId === look.id}
                  onClick={() => onDelete(look)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center text-[#6E7783] hover:text-[#0F1217] disabled:opacity-40"
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
              {ids.length > 0 && (
                <Link
                  href={`/ai-fitting?items=${encodeURIComponent(ids.join(','))}`}
                  className="flex h-9 items-center justify-center border border-[#E2E6EB] text-xs font-semibold text-[#0F1217] hover:bg-[#F3F5F8]"
                >
                  입어 보기
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
