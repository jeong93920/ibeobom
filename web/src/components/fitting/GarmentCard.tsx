import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { SizeAdviceNote } from '@/components/fitting/SizeAdviceNote';
import type { PhotoState } from '@/lib/fitting/garment-image';
import { measureText, sizeDiffText, sizesOf, type RoomItem } from '@/lib/fitting/room-items';
import type { References } from '@/lib/fitting/size-advice';

const CATEGORY_LABEL = { top: '상의', bottom: '하의', outer: '아우터' };
const chip = 'min-w-9 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors';

interface GarmentCardProps {
  item: RoomItem;
  photo: PhotoState;
  placed: boolean;
  size: string;
  saving: boolean;
  /** 내 기준 옷. 못 불러왔으면 null이고 추천을 보이지 않는다 */
  references: References | null;
  fixHref: string;
  onToggle: () => void;
  onSize: (size: string) => void;
  onSaveSize: () => void;
  onPickPhoto: (src: string) => void;
  onRetry: () => void;
}

function statusText(item: RoomItem, photo: PhotoState, placed: boolean): string {
  if (item.images.length === 0) return '쓸 사진이 없어요';
  if (photo.status === 'loading') return '사진 준비 중…';
  return placed ? '보드에 있음' : '눌러서 올리기';
}

export function GarmentCard({
  item, photo, placed, size, saving, references, fixHref, onToggle, onSize, onSaveSize, onPickPhoto, onRetry,
}: GarmentCardProps) {
  const [choosing, setChoosing] = useState(false);
  // 보드는 어울림을 보는 곳이라 사이즈와 실측은 누를 때만 보여 준다
  const [sizing, setSizing] = useState(false);
  const ready = photo.status === 'ready';
  const sizes = sizesOf(item.sizeTable);
  const measures = measureText(item.sizeTable, size);
  const diff = sizeDiffText(item, size);
  const canPick = item.images.length > 0 && !item.isCutout;
  const needsInfo = !item.category || item.images.length === 0 || !measures;
  const thumbnail = ready ? photo.photo.src : (item.pickedImage ?? item.images[0]);

  return (
    <li className={` p-3 transition-colors ${placed ? 'bg-white ring-2 ring-[#0F1217]' : 'bg-[#F3F5F8] hover:bg-[#EDF0F4]'}`}>
      <button
        type="button"
        onClick={onToggle}
        disabled={item.images.length === 0}
        aria-pressed={placed}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white">
          {thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbnail} alt="" className={`h-full w-full ${ready ? 'object-contain' : 'object-cover'}`} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-[#5E6773]">
            {[
              item.category && CATEGORY_LABEL[item.category],
              item.brand,
              // 같은 옷을 색상이나 사이즈만 달리 담았을 때 구분되게
              item.overrides.color,
              item.source === 'cart' && item.savedSize,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="block truncate text-sm font-semibold text-[#0F1217]">{item.name}</span>
          <span className={`block text-xs ${placed ? 'font-semibold text-[#0F1217]' : 'text-[#5E6773]'}`}>
            {statusText(item, photo, placed)}
          </span>
        </span>
      </button>

      {placed && sizing && (
        <div className="mt-3 border-t border-[#E8ECF0] pt-3">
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
                      ? 'border-[#0F1217] bg-[#0F1217] text-white'
                      : 'border-[#E2E6EB] bg-white text-[#0F1217] hover:bg-[#F3F5F8]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs leading-5 text-[#5E6773]">
            {measures && item.ownSize === size && '직접 넣은 실측: '}
            {measures ?? `${size ? `${size} ` : ''}실측이 없어요${ready ? '. 기본 크기로 놓았어요' : ''}`}
          </p>
          {photo.status !== 'ready' && photo.status !== 'loading' && (
            <p className="text-xs leading-5 text-[#5E6773]">배경을 지우지 못해 상품 사진 그대로 놓았어요</p>
          )}
          {diff && <p className="text-xs font-semibold leading-5 text-[#0F1217]">{diff}</p>}
          {references && <SizeAdviceNote item={item} size={size} references={references} />}
          {ready && photo.photo.rough && (
            <p className="text-xs leading-5 text-[#5E6773]">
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

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[#5E6773] empty:hidden">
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
        {placed && (
          <button type="button" aria-expanded={sizing} onClick={() => setSizing((open) => !open)} className="underline underline-offset-2">
            {sizing ? '사이즈 닫기' : '사이즈 보기'}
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
                aria-label={`${i + 1}번째 사진으로 바꾸기`}
                className={`block h-20 w-16 overflow-hidden rounded-lg border ${
                  ready && photo.photo.from === src ? 'border-2 border-[#0F1217]' : 'border-[#E2E6EB]'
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
