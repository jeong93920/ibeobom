'use client';

import { useMemo } from 'react';
import {
  makeBody,
  mannequinShapes,
  viewBox,
  type BodyInput,
  type BodyType,
} from '@ibeobom/fitting';

interface MannequinPreviewProps {
  input: BodyInput;
  showGuides?: boolean;
}

const BODY_TYPE_LABEL: Record<BodyType, string> = {
  slim: '마름',
  normal: '보통',
  chubby: '통통',
};

export function MannequinPreview({
  input,
  showGuides = true,
}: MannequinPreviewProps) {
  const { body, shapes, svgViewBox } = useMemo(() => {
    const computed = makeBody(input);
    return {
      body: computed,
      shapes: mannequinShapes(computed),
      svgViewBox: viewBox(computed),
    };
  }, [input]);

  const halfGuideWidth = body.heightCm * 0.3;

  return (
    <div className="flex flex-col items-center rounded-xl border border-[#E2E6EB] bg-[#F7F9FB] p-4">
      <div className="mb-2 flex w-full items-center justify-between">
        <span className="text-xs font-semibold text-[#0F1217]">
          마네킹 미리보기
        </span>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5E6773] ring-1 ring-[#E2E6EB]">
          {input.heightCm}cm · {input.weightKg}kg ·{' '}
          {BODY_TYPE_LABEL[input.bodyType ?? 'normal']}
        </span>
      </div>

      <div className="flex h-72 w-full items-center justify-center md:h-96">
        <svg
          viewBox={svgViewBox}
          className="h-full w-auto max-w-full"
          role="img"
          aria-label={`키 ${input.heightCm}cm, 몸무게 ${input.weightKg}kg 마네킹 미리보기`}
        >
          {shapes.paths.map((d, index) => (
            <path
              key={index}
              d={d}
              fill="#E7E5E4"
              stroke="#78716C"
              strokeWidth={0.5}
              strokeLinejoin="round"
            />
          ))}
          {shapes.ellipses.map((ellipse, index) => (
            <ellipse
              key={index}
              cx={ellipse.cx}
              cy={ellipse.cy}
              rx={ellipse.rx}
              ry={ellipse.ry}
              fill="#E7E5E4"
              stroke="#78716C"
              strokeWidth={0.5}
            />
          ))}

          {showGuides &&
            shapes.guides.map((guide) => (
              <g key={guide.label}>
                <line
                  x1={-halfGuideWidth}
                  y1={guide.y}
                  x2={halfGuideWidth}
                  y2={guide.y}
                  stroke="#A8A29E"
                  strokeWidth={0.4}
                  strokeDasharray="2 2"
                />
                <text
                  x={halfGuideWidth - 1}
                  y={guide.y - 1.5}
                  textAnchor="end"
                  fontSize={4.2}
                  fill="#78716C"
                >
                  {guide.label}
                </text>
              </g>
            ))}
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap justify-center gap-1.5 text-[11px] text-[#5E6773]">
        <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[#E2E6EB]">
          어깨 {Math.round(body.shoulderWidth)}cm
          {input.shoulderCm ? ' (입력)' : ' (추정)'}
        </span>
        <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[#E2E6EB]">
          허리 {input.waistCircumferenceCm ? `${input.waistCircumferenceCm}cm (입력)` : '추정'}
        </span>
      </div>
    </div>
  );
}