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
      <div className="relative aspect-square overflow-hidden rounded-[20px] bg-[#F2F2F2]">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={name} className="h-full w-full object-cover mix-blend-multiply" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-[#999999]">이미지 없음</div>
        )}

        {onSelect && (
          <button
            type="button"
            onClick={onSelect}
            aria-pressed={isSelected}
            aria-label={isSelected ? `${name} 선택 해제` : `${name} 선택`}
            className={[
              'absolute left-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors',
              isSelected ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#D4D4D4] bg-white/90 text-transparent hover:border-[#111111]',
            ].join(' ')}
          >
            <Icon name="check" size={15} strokeWidth={2.2} />
          </button>
        )}

        {tag && (
          <span className="absolute right-3 top-3 rounded-full bg-white px-3 py-1 text-[11px] font-medium text-[#111111]">
            {tag}
          </span>
        )}

        {notice && <div className="absolute inset-x-3 bottom-3">{notice}</div>}
      </div>

      <div className="mt-3 flex flex-col gap-0.5 lg:flex-row lg:items-start lg:justify-between lg:gap-2">
        <h3 className="line-clamp-2 min-w-0 text-sm font-medium leading-5 text-[#111111] sm:text-[15px]">{name}</h3>
        <span className="shrink-0 text-sm font-semibold text-[#111111] sm:text-[15px]">{price.toLocaleString('ko-KR')}원</span>
      </div>
      <p className="mt-1 truncate text-xs text-[#888888]">
        {brand} · {MALL_LABEL[mall]}
      </p>

      {meta && <div className="mt-2">{meta}</div>}
      {actions && <div className="mt-3 flex items-center gap-2">{actions}</div>}
    </article>
  );
}
