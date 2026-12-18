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
    <div className="flex min-h-[240px] w-full flex-col items-center justify-center gap-3 rounded-[20px] bg-[#F5F5F5] p-8 text-center">
      {type === 'loading' && (
        <span
          aria-label="로딩 중"
          className="h-6 w-6 animate-spin rounded-full border-2 border-[#111111] border-t-transparent"
        />
      )}
      <p
        className={[
          'text-base font-semibold',
          type === 'error' ? 'text-[#DC2626]' : 'text-[#111111]',
        ].join(' ')}
      >
        {title}
      </p>
      {description && (
        <p className="max-w-sm text-sm leading-6 text-[#777777]">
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