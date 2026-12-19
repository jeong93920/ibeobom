import { dress, mannequinShapes, toGeometry, viewBox, type Body, type FittingItem } from '@ibeobom/fitting';
import { calculateGarmentPlacement } from '../../../../server/size/placement.ts';

export interface StageLayer extends FittingItem {
  src: string;
  label: string;
}

// 마네킹과 입힌 옷을 cm 좌표로 그린다. 옷 크기는 실측표 그대로 (F-22)
export function FittingStage({ body, worn }: { body: Body; worn: StageLayer[] }) {
  const { paths, ellipses } = mannequinShapes(body);
  const layers = dress({ worn }, toGeometry(body), calculateGarmentPlacement);
  // 긴 바지는 발밑까지 내려온다. 화면 밖으로 잘리거나 넘치지 않게 그만큼 넓게 본다
  const [left, top, width, height] = viewBox(body).split(' ').map(Number);
  const bottom = Math.max(top + height, ...layers.map(({ placement: p }) => p.yCm + p.heightCm + 2));
  const names = worn.map((w) => w.label).join(', ');
  const skin = { fill: '#E7E5E4', stroke: '#A8A29E', strokeWidth: 0.4 };

  return (
    <svg
      viewBox={`${left} ${top} ${width} ${bottom - top}`}
      role="img"
      aria-label={`키 ${body.heightCm}cm 마네킹${names ? `, 입은 옷: ${names}` : ''}`}
      className="h-full w-full"
    >
      {paths.map((d, i) => (
        <path key={i} d={d} strokeLinejoin="round" {...skin} />
      ))}
      {ellipses.map((e, i) => (
        <ellipse key={i} cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} {...skin} />
      ))}
      {layers.map(({ item, placement: p }) => (
        <image
          key={item.id}
          href={(item as StageLayer).src}
          x={p.xCm}
          y={p.yCm}
          width={p.widthCm}
          height={p.heightCm}
          // 가로를 실측 단면에 따로 맞춰서 사진 비율과 조금 다를 수 있다
          preserveAspectRatio="none"
        />
      ))}
    </svg>
  );
}
