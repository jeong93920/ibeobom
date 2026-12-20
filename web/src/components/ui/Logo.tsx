// 입어봄 로고: 소문자 ibeobom 밑에 줄자 눈금.
// - ruler: 굵은 글자 + 눈금 10칸 + cm (메뉴 바처럼 작은 자리)
// - fit:   글자가 점점 굵어지고 눈금 20칸 + 0·50·100 (큰 자리)
// - size:  fit과 같지만 눈금도 같이 굵어지고 XS→XL (큰 자리)
// 글자 크기는 className의 text-* 로 정한다. 눈금은 글자 폭을 따라 늘어난다.

type LogoVariant = 'ruler' | 'fit' | 'size';

const LETTERS = ['i', 'b', 'e', 'o', 'b', 'o', 'm'];
const RAMP = [170, 290, 410, 530, 650, 775, 900];

function Ticks({ variant }: { variant: LogoVariant }) {
  const count = variant === 'ruler' ? 10 : 20;
  const ticks = Array.from({ length: count + 1 }, (_, i) => {
    const x = (i / count) * 100;
    const major = variant === 'ruler' ? i % 5 === 0 : i % 10 === 0;
    const middle = variant !== 'ruler' && i % 5 === 0;
    const length = major ? 11 : middle ? 6.5 : variant === 'ruler' ? 5.5 : 3.5;
    const width = variant === 'size' ? 1 + (i / count) * 2.4 : variant === 'ruler' ? (major ? 2 : 1.5) : major ? 1.6 : middle ? 1.3 : 0.9;
    return <line key={i} x1={x} x2={x} y1={1} y2={1 + length} strokeWidth={width} vectorEffect="non-scaling-stroke" />;
  });
  // 그림은 자리만 채우고 폭을 정하지 않게 띄워 둔다. 아이폰 사파리는 svg의 원래 폭을 글자 폭으로 쳐서 눈금이 길게 늘어났다
  return (
    <span className={`relative block ${variant === 'ruler' ? 'h-[0.3em]' : 'h-[0.24em]'}`}>
      <svg
        viewBox="0 0 100 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 block h-full w-full overflow-visible"
        stroke="currentColor"
        strokeLinecap="butt"
      >
        <line x1={0} x2={100} y1={1} y2={1} strokeWidth={variant === 'ruler' ? 2 : 1.6} vectorEffect="non-scaling-stroke" />
        {ticks}
      </svg>
    </span>
  );
}

export function Logo({ variant = 'ruler', className = '' }: { variant?: LogoVariant; className?: string }) {
  const labels = variant === 'size' ? ['XS', 'S', 'M', 'L', 'XL'] : variant === 'fit' ? ['0', '50', '100'] : null;
  return (
    <span className={`relative inline-flex flex-col font-[family-name:var(--font-logo)] leading-none ${className}`}>
      <span className="sr-only">입어봄</span>
      <span aria-hidden="true" className="tracking-[-0.055em]">
        {LETTERS.map((ch, i) => (
          <span key={i} style={{ fontWeight: variant === 'ruler' ? 900 : RAMP[i] }}>
            {ch}
          </span>
        ))}
      </span>
      <span aria-hidden="true" className="relative mt-[0.06em] px-[0.03em]">
        <Ticks variant={variant} />
        {variant === 'ruler' && (
          <span className="absolute left-full top-0 ml-[0.1em] text-[0.26em] font-bold leading-none text-[#808994]">cm</span>
        )}
        {labels && (
          <span className="relative mt-[0.1em] block h-[0.2em] text-[0.16em] font-medium tracking-normal text-[#808994]">
            {labels.map((label, i) => (
              <span
                key={label}
                className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${(i / (labels.length - 1)) * 100}%` }}
              >
                {label}
              </span>
            ))}
          </span>
        )}
      </span>
    </span>
  );
}
