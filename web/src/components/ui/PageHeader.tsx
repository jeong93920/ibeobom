import type { ReactNode } from 'react';

// 화면 맨 위 제목: 첫 화면처럼 작은 영문 라벨, 큰 굵은 영문 글자, 한글 설명.
// - word:  크게 보이는 영문 (CART, CLOSET …). 화면 읽기 프로그램에는 title을 읽어 준다.
// - title: 한글 제목 (h1)
// - count: 제목 옆 숫자 (선택)
// - actions: 오른쪽 버튼들 (선택)
export function PageHeader({
  label,
  word,
  title,
  count,
  description,
  actions,
  className = '',
}: {
  label: string;
  word: string;
  title: string;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`mb-8 border-b border-[#0F1217] pb-6 ${className}`}>
      <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.32em] text-[#0F1217]">
        <span className="block h-px w-8 bg-[#0F1217]" />
        {label}
      </p>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p
            aria-hidden="true"
            className="font-[family-name:var(--font-logo)] text-5xl font-black uppercase leading-[0.9] tracking-[-0.05em] text-[#0F1217] sm:text-7xl"
          >
            {word}
            {count !== undefined && <sup className="ml-2 align-top text-lg tracking-normal text-[#939BA6] sm:text-2xl">{count}</sup>}
          </p>
          <h1 className="mt-3 text-sm font-semibold text-[#0F1217]">
            {title}
            {count !== undefined && <span className="sr-only"> {count}개</span>}
          </h1>
          {description && <p className="mt-1 max-w-xl text-sm text-[#5E6773]">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
