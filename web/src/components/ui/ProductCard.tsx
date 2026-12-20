import type { ReactNode } from 'react';
import { Icon } from './Icon';

export type MallType = 'musinsa' | '29cm';

export interface ProductCardProps {
  mall: MallType;
  brand: string;
  name: string;
  price: number;
  imageUrl?: string | null;
  /** 사진 오른쪽 위 분류 태그 (상의, 하의 등) */
  tag?: string;
  isSelected?: boolean;
  onSelect?: () => void;
  /** 이름 아래 줄 (사이즈 고르기 등) */
  meta?: ReactNode;
  /** 맨 아래 버튼 줄 */
  actions?: ReactNode;
  /** 사진 위 작은 알림 (정보 채우기 등) */
  notice?: ReactNode;
}

export const MALL_LABEL: Record<MallType, string> = { musinsa: '무신사', '29cm': '29CM' };

export function ProductCard({
  mall,
  brand,
  name,
  price,
  imageUrl,
  tag,
  isSelected = false,
  onSelect,
  meta,
  actions,
  notice,
}: ProductCardProps) {
  return (
    <article className="flex min-w-0 flex-col">
      <div className="relative aspect-square overflow-hidden bg-[#EFF2F5]">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={name} className="h-full w-full object-cover mix-blend-multiply" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-[#939BA6]">이미지 없음</div>
        )}

        {onSelect && (
          <button
            type="button"
            onClick={onSelect}
            aria-pressed={isSelected}
            aria-label={isSelected ? `${name} 선택 해제` : `${name} 선택`}
            className={[
              'absolute left-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors',
              isSelected ? 'border-[#0F1217] bg-[#0F1217] text-white' : 'border-[#D3D8DE] bg-white/90 text-transparent hover:border-[#0F1217]',
            ].join(' ')}
          >
            <Icon name="check" size={15} strokeWidth={2.2} />
          </button>
        )}

        {tag && (
          <span className="absolute right-3 top-3 bg-white px-3 py-1 text-[11px] font-medium text-[#0F1217]">
            {tag}
          </span>
        )}

        {notice && <div className="absolute inset-x-3 bottom-3">{notice}</div>}
      </div>

      <div className="mt-3 flex flex-col gap-0.5 lg:flex-row lg:items-start lg:justify-between lg:gap-2">
        <h3 className="line-clamp-2 min-w-0 text-sm font-medium leading-5 text-[#0F1217] sm:text-[15px]">{name}</h3>
        <span className="shrink-0 text-sm font-semibold text-[#0F1217] sm:text-[15px]">{price > 0 ? `${price.toLocaleString('ko-KR')}원` : '가격 모름'}</span>
      </div>
      <p className="mt-1 truncate text-xs text-[#808994]">
        {[brand, MALL_LABEL[mall]].filter(Boolean).join(' · ')}
      </p>

      {meta && <div className="mt-2">{meta}</div>}
      {actions && <div className="mt-3 flex items-center gap-2">{actions}</div>}
    </article>
  );
}
