import type { ReactNode } from 'react';
import { Button } from './Button';

interface StateViewProps {
  type: 'loading' | 'empty' | 'error';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  extra?: ReactNode;
}

export function StateView({
  type,
  title,
  description,
  actionLabel,
  onAction,
  extra,
}: StateViewProps) {
  return (
    <div className="flex min-h-[200px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-[#E5E5E5] bg-[#F5F5F5]/60 p-6 text-center">
      {type === 'loading' && (
        <span
          aria-label="로딩 중"
          className="h-6 w-6 animate-spin rounded-full border-2 border-[#111111] border-t-transparent"
        />
      )}
      <p
        className={[
          'text-sm font-semibold',
          type === 'error' ? 'text-[#DC2626]' : 'text-[#111111]',
        ].join(' ')}
      >
        {title}
      </p>
      {description && (
        <p className="max-w-xs text-xs leading-5 text-[#666666]">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <Button size="sm" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
      {extra}
    </div>
  );
}