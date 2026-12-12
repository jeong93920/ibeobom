# fitting (피팅룸)

담당: B (JInsoo). 마네킹 치수 계산과 그리기, 옷 겹치기 코드가 들어갑니다. 화면 프레임워크와 상관없는 순수 TypeScript라서 `web/`에서도, 나중에 MCP 서버에서도 가져다 쓸 수 있습니다.

## 지금 들어 있는 것

| 파일 | 내용 |
|---|---|
| `src/body.ts` | 키·몸무게·체형(+세부 치수) → 마네킹 치수 (`makeBody`), C의 위치 계산에 넘길 기준 좌표 (`toGeometry`) |
| `src/shapes.ts` | 마네킹을 그릴 SVG path와 타원 (`mannequinShapes`), 전체 `viewBox` |
| `prototype/` | #4 시제품 (브라우저에서 바로 보는 페이지, 서비스 코드 아님) |

좌표는 전부 cm입니다. SVG `viewBox`도 cm라서 옷 이미지를 실측 cm 그대로 올리면 됩니다.

## 테스트

Node 22.18 이상이면 TypeScript를 따로 설치하지 않고 바로 돌아갑니다.

```bash
cd fitting
npm test
```

## jwa(D)에게: 키·체형 입력 화면(#17) 미리보기에 쓰는 법

```tsx
import { makeBody, mannequinShapes, viewBox } from '@ibeobom/fitting';

export function MannequinPreview({ heightCm, weightKg, bodyType }: Props) {
  const body = makeBody({ heightCm, weightKg, bodyType });
  const { paths, ellipses } = mannequinShapes(body);
  return (
    <svg viewBox={viewBox(body)} className="h-96">
      {paths.map((d, i) => <path key={i} d={d} className="fill-stone-200 stroke-stone-400" strokeWidth={0.3} />)}
      {ellipses.map((e, i) => <ellipse key={i} {...e} className="fill-stone-200 stroke-stone-400" strokeWidth={0.3} />)}
    </svg>
  );
}
```

`makeBody`는 키(140~200cm)나 몸무게(35~130kg)가 범위를 벗어나면 오류를 던집니다. 입력 중간값(예: 키를 "17"까지 쳤을 때)은 화면에서 막거나 try/catch로 이전 마네킹을 유지해 주세요.

## web에서 가져다 쓰려면 필요한 설정

#2, #6 PR이 합쳐진 뒤에 맞추면 됩니다.

- 루트 `package.json`의 `workspaces`에 `"fitting"` 추가
- `web/next.config.ts`에 `transpilePackages: ['@ibeobom/fitting']`
- `web/tsconfig.json`에 `"allowImportingTsExtensions": true` (패키지 안에서 `./body.ts`처럼 확장자를 붙여 import 하기 때문)

## C(sehun)의 위치 계산과 이어 붙이기

PR #48의 `calculateGarmentPlacement`에 `mannequin: toGeometry(body)`를 넘기면 됩니다. 상의는 목 부분이 어깨선보다 3cm 위로 올라오기 때문에, `toGeometry`가 `shoulderYCm`을 그만큼 올려서 줍니다.
