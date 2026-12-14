# fitting (피팅룸)

담당: B (JInsoo). 마네킹 치수 계산과 그리기, 옷 겹치기 코드가 들어갑니다. 화면 프레임워크와 상관없는 순수 TypeScript라서 `web/`에서도, 나중에 MCP 서버에서도 가져다 쓸 수 있습니다.

## 지금 들어 있는 것

| 파일 | 내용 |
|---|---|
| `src/body.ts` | 키·몸무게·체형(+세부 치수) → 마네킹 치수 (`makeBody`), C의 위치 계산에 넘길 기준 좌표 (`toGeometry`) |
| `src/shapes.ts` | 마네킹을 그릴 SVG path와 타원 (`mannequinShapes`), 전체 `viewBox` |
| `src/placement.ts` | 옷 크기·위치 계산 (`calculateGarmentPlacement`, #48과 같은 임시 함수), 사진에서 밑단·몸통 폭 재기 (`measureGarmentImage`), 실측에 맞추기 (`fitToMeasure`) |
| `src/outfit.ts` | 입히기·벗기기 (`toggleWear`), 사이즈 바꾸기 (`changeSize`), 그릴 순서와 위치 (`dress`) |
| `src/cutout.ts` | 상품 이미지 중 단독컷 고르기 (`pickFlatLay`), 단색 배경 지우기 (`removeSolidBackground`), 옷 부분 잘라내기 (`cropTo`) |
| `demo/` | QA용 피팅룸 화면. `npm run demo`로 실행 ([demo/README.md](demo/README.md)) |
| `prototype/` | #4 시제품 (브라우저에서 바로 보는 페이지, 서비스 코드 아님) |

좌표는 전부 cm입니다. SVG `viewBox`도 cm라서 옷 이미지를 실측 cm 그대로 올리면 됩니다.

## 마네킹에 옷 입히기 (#13)

```tsx
import { dress, toggleWear, changeSize, emptyOutfit, makeBody, toGeometry } from '@ibeobom/fitting';

const geometry = toGeometry(makeBody(profile));
const [outfit, setOutfit] = useState(emptyOutfit());

// 옷 목록에서 누르면 입히고 다시 누르면 벗김. 같은 종류면 바꿔 입힘
onClick={() => setOutfit((o) => toggleWear(o, item))}
// 사이즈 버튼
onClick={() => setOutfit((o) => changeSize(o, item.id, 'L'))}

{dress(outfit, geometry).map(({ item, placement: p }) => (
  <image key={item.id} href={item.src} x={p.xCm} y={p.yCm} width={p.widthCm} height={p.heightCm}
         preserveAspectRatio="none" />
))}
```

- 그리는 순서는 하의 → 상의 → 아우터. 입힌 순서와 상관없이 `dress()`가 정렬해서 줌
- 실측표가 없으면 종류별 기본 총장(상의 65, 하의 100, 아우터 75cm)
- `preserveAspectRatio="none"`이 꼭 필요함. 가로를 실측 가슴단면에 따로 맞추기 때문에 이미지 비율과 조금 달라질 수 있음
- `item.image.measure`는 상품을 담을 때 `measureGarmentImage()`로 한 번 재서 이미지와 같이 저장해 두기

사진에서 잰 값을 쓰는 이유 (실제 상품으로 확인)

- 긴소매 단독컷은 소매가 밑단보다 아래로 내려와서, 이미지 높이를 총장으로 보면 옷 전체가 작게 그려짐. 무신사 와플 긴소매는 밑단이 이미지 높이의 89% 위치라 11% 정도 작게 그려졌음. 가운데 세로줄이 끝나는 곳을 밑단으로 봐서 고침
- 고친 뒤 사진 속 몸통 폭을 실측과 비교하면 상의 2장, 바지 3장 모두 2~8% 차이. 이 차이는 가슴단면·허리단면에 가로를 맞춰서 없앰
- 잰 값이 이미지 비율로 그린 폭과 30% 넘게 다르면 잘못 잰 것으로 보고 가로는 그대로 둠

`calculateGarmentPlacement`는 sehun의 #48과 입력·출력이 같은 임시 함수입니다. #48이 합쳐지면 `dress(outfit, geometry, calculateGarmentPlacement)`처럼 그쪽 함수를 넘기면 됩니다.

## 옷 이미지 준비 (#12)

`src/cutout.ts`는 캔버스에 묶이지 않게 RGBA 픽셀 배열(`{ width, height, data }`)만 받습니다. 브라우저에서는 `ctx.getImageData()` 결과를 그대로 넘기면 됩니다.

```ts
import { pickFlatLay, cropTo } from '@ibeobom/fitting';

const images = productImages.map(toImageData); // 상품 이미지들을 캔버스에 그려서 getImageData
const { index, checks } = pickFlatLay(images);
if (index === null) {
  // 단독컷이 없음 → 사용자가 직접 이미지를 고르거나 올리게 함 (F-15)
} else {
  const { image, box } = checks[index].cutout; // 배경 지운 이미지
  const garment = cropTo(image, box!);        // 이걸 PNG로 저장하고 aspect = width / height
}
```

단독컷 판별은 규칙 기반입니다. 실제 무신사·29CM 이미지 10장(단독컷 5, 착용컷 5)으로 확인했을 때 10장 모두 맞았지만, 표본이 작아서 틀릴 수 있다고 보고 화면에서 이미지를 바꿀 수 있게 해야 합니다.

- 가장자리가 거의 한 가지 색인지 (스튜디오 배경)
- 지우고 남은 부분이 사진 가장자리에 닿는지 (착용컷은 보통 다리나 머리가 잘림)
- 남은 부분 위쪽 20%가 살색 위주인지 (얼굴). 베이지 옷도 살색 범위에 걸려서 위쪽과 전체 비율을 비교함
- 약한 곳: 단색 배경에 모델 전신이 여백 있게 찍힌 사진은 살색 기준 하나로만 걸러짐. 머리를 가린 사진이면 단독컷으로 잘못 볼 수 있음
- 처리 시간: 600px 기준 15~200ms (배경이 넓고 연한 회색일수록 오래 걸림)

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
