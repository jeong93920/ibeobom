import type { ReactNode } from 'react';

export type MallType = 'musinsa' | '29cm';

export interface ProductCardProps {
  mall: MallType;
  brand: string;
  name: string;
  price: number;
  imageUrl?: string | null;
  selectedSize?: string | null;
  isSelected?: boolean;
  onSelect?: () => void;
  actions?: ReactNode;
}

const MALL_BADGE: Record<MallType, { label: string; className: string }> = {
  musinsa: {
    label: '무신사',
    className: 'bg-[#111111] text-white',
  },
  '29cm': {
    label: '29CM',
    className: 'bg-[#EEF2FF] text-[#375FFF]',
  },
};

export function ProductCard({
  mall,
  brand,
  name,
  price,
  imageUrl,
  selectedSize,
  isSelected = false,
  onSelect,
  actions,
}: ProductCardProps) {
  const badge = MALL_BADGE[mall];

  return (
    <article
      className={[
        'flex flex-col gap-3 rounded-xl border bg-white p-3 transition-colors',
        isSelected ? 'border-[#111111] ring-1 ring-[#111111]' : 'border-[#E5E5E5]',
      ].join(' ')}
    >
      <div
        onClick={onSelect}
        role={onSelect ? 'button' : undefined}
        tabIndex={onSelect ? 0 : undefined}
        onKeyDown={
          onSelect
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect();
                }
              }
            : undefined
        }
        className={[
          'flex items-start gap-3',
          onSelect ? 'cursor-pointer' : '',
        ].join(' ')}
      >
        <div className="h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-[#F5F5F5]">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={name}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-[#999999]">
              이미지 없음
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <span
              className={[
                'inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[11px] font-medium leading-4',
                badge.className,
              ].join(' ')}
            >
              {badge.label}
            </span>
            <span className="truncate text-xs font-medium text-[#666666]">
              {brand}
            </span>
          </div>

          <h3 className="line-clamp-2 text-sm font-medium leading-5 text-[#111111]">
            {name}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#111111]">
              {price.toLocaleString('ko-KR')}원
            </span>
            {selectedSize && (
              <span className="rounded bg-[#F5F5F5] px-2 py-0.5 text-xs font-medium text-[#666666]">
                사이즈 {selectedSize}
              </span>
            )}
          </div>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E5E5] pt-3">
          {actions}
        </div>
      )}
    </article>
  );
}