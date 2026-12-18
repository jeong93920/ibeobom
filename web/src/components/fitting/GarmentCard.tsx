import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import type { PhotoState } from '@/lib/fitting/garment-image';
import { measureText, sizeDiffText, sizesOf, type RoomItem } from '@/lib/fitting/room-items';

const CATEGORY_LABEL = { top: '상의', bottom: '하의', outer: '아우터' };
const chip = 'min-w-9 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors';

interface GarmentCardProps {
  item: RoomItem;
  photo: PhotoState;
  worn: boolean;
  size: string;
  saving: boolean;
  fixHref: string;
  onToggle: () => void;
  onSize: (size: string) => void;
  onSaveSize: () => void;
  onPickPhoto: (src: string) => void;
  onRetry: () => void;
}

function statusText(item: RoomItem, photo: PhotoState, worn: boolean): string {
  if (!item.category) return '옷 종류를 채우면 입힐 수 있어요';
  if (item.images.length === 0) return '입힐 사진이 없어요';
  if (photo.status === 'loading') return '사진 준비 중…';
  if (photo.status === 'choose') return '옷만 찍힌 사진을 못 찾았어요. 사진을 골라 주세요';
  if (photo.status === 'error') return photo.message;
  return worn ? '입는 중 · 누르면 벗겨요' : '누르면 입혀요';
}

export function GarmentCard({
  item, photo, worn, size, saving, fixHref, onToggle, onSize, onSaveSize, onPickPhoto, onRetry,
}: GarmentCardProps) {
  const [choosing, setChoosing] = useState(false);
  const ready = photo.status === 'ready';
  const sizes = sizesOf(item.sizeTable);
  const measures = measureText(item.sizeTable, size);
  const diff = sizeDiffText(item, size);
  const canPick = item.images.length > 0 && item.category !== null && !item.isCutout;
  const needsInfo = !item.category || item.images.length === 0 || !measures;
  const thumbnail = ready ? photo.photo.src : (item.pickedImage ?? item.images[0]);

  return (
    <li className={`rounded-[20px] p-3 transition-colors ${worn ? 'bg-white ring-2 ring-[#111111]' : 'bg-[#F5F5F5] hover:bg-[#EFEFEF]'}`}>
      <button
        type="button"
        onClick={onToggle}
        disabled={!ready}
        aria-pressed={worn}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white">
          {thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbnail} alt="" className="h-full w-full object-contain" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-[#666666]">
            {[
              item.category && CATEGORY_LABEL[item.category],
              item.brand,
              // 같은 옷을 사이즈만 달리 담았을 때 구분되게
              item.source === 'cart' && item.savedSize,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="block truncate text-sm font-semibold text-[#111111]">{item.name}</span>
          <span className={`block text-xs ${worn ? 'font-semibold text-[#111111]' : 'text-[#666666]'}`}>
            {statusText(item, photo, worn)}
          </span>
        </span>
      </button>

      {worn && (
        <div className="mt-3 border-t border-[#EBEBEB] pt-3">
          {sizes.length > 1 && (
            <div role="group" aria-label={`${item.name} 사이즈`} className="mb-2 flex flex-wrap gap-1.5">
              {sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={s === size}
                  onClick={() => onSize(s)}
                  className={`${chip} ${
                    s === size
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-[#E5E5E5] bg-white text-[#111111] hover:bg-[#F5F5F5]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs leading-5 text-[#666666]">
            {measures && item.ownSize === size && '직접 넣은 실측: '}
            {measures ?? `${size ? `${size} ` : ''}실측이 없어서 기본 크기로 그렸어요`}
          </p>
          {diff && <p className="text-xs font-semibold leading-5 text-[#111111]">{diff}</p>}
          {ready && photo.photo.rough && (
            <p className="text-xs leading-5 text-[#666666]">
              옷만 찍힌 사진이 아니라서 모델이나 배경이 같이 보일 수 있어요
            </p>
          )}
          {/* 담아 둔 사이즈가 실측표에 없어 차이를 못 보여 줄 때도 다른 사이즈를 고르면 저장할 수 있게 */}
          {item.source === 'cart' && size && size !== item.savedSize && (
            <Button size="sm" variant="outline" className="mt-2" disabled={saving} onClick={onSaveSize}>
              장바구니도 이 사이즈로
            </Button>
          )}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[#666666] empty:hidden">
        {photo.status === 'error' && canPick && (
          <button type="button" onClick={onRetry} className="underline underline-offset-2">
            다시 시도
          </button>
        )}
        {canPick && photo.status !== 'loading' && (item.images.length > 1 || photo.status === 'choose') && (
          <button
            type="button"
            aria-expanded={choosing}
            onClick={() => setChoosing((open) => !open)}
            className="underline underline-offset-2"
          >
            {choosing ? '사진 닫기' : photo.status === 'choose' ? '사진 고르기' : '다른 사진으로'}
          </button>
        )}
        {item.source === 'cart' && (
          <Link href={fixHref} className="underline underline-offset-2">
            {needsInfo ? '정보 채우기' : '정보 고치기'}
          </Link>
        )}
      </div>

      {choosing && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {item.images.map((src, i) => (
            <li key={src} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setChoosing(false);
                  onPickPhoto(src);
                }}
                aria-label={`${i + 1}번째 사진으로 입히기`}
                className={`block h-20 w-16 overflow-hidden rounded-lg border ${
                  ready && photo.photo.from === src ? 'border-2 border-[#111111]' : 'border-[#E5E5E5]'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
