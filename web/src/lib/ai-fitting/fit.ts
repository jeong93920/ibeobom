// AI 피팅 화면에서 쓰는 계산. 그림과 실측은 data.json(마네킹 3개 × 옷 5벌, 미리 만든 것)에 있다.

export type Category = 'top' | 'bottom';

export interface FitBody {
  id: string;
  label: string;
  sex: 'f' | 'm';
  heightCm: number;
  weightKg: number;
}

export interface FitGarment {
  id: string;
  name: string;
  category: Category;
  brand: string;
  /** 몸마다 가장 잘 맞는 사이즈 (AI 그림을 뽑은 기준 사이즈) */
  fit: Record<string, string>;
  sizes: string[];
  /** 사이즈별 실측 [이름, cm] */
  measures: Record<string, [string, number][]>;
}

export const CATEGORY_LABEL: Record<Category, string> = { top: '상의', bottom: '하의' };

export function layerSrc(bodyId: string, garmentId: string, size: string): string {
  return `/ai-fitting/${bodyId}/${garmentId}-${size}.webp`;
}

export function measureText(g: FitGarment, size: string): string {
  return (g.measures[size] ?? []).map(([name, cm]) => `${name} ${cm}cm`).join(' · ');
}

const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(Math.round(n * 10) / 10)}`;

// 추천 사이즈와 비교한 차이. 같은 사이즈거나 비교할 실측이 없으면 null
export function diffText(g: FitGarment, from: string, to: string): string | null {
  if (from === to) return null;
  const base = new Map(g.measures[from] ?? []);
  const parts = (g.measures[to] ?? [])
    .filter(([name, cm]) => base.has(name) && Math.abs(cm - base.get(name)!) >= 0.5)
    .slice(0, 3)
    .map(([name, cm]) => `${name} ${signed(cm - base.get(name)!)}cm`);
  return parts.length ? `${from}보다 ${parts.join(', ')}` : null;
}

// 추천보다 작은지 큰지 (사이즈 목록 순서로)
export function fitNote(g: FitGarment, recommended: string, size: string): string | null {
  const d = g.sizes.indexOf(size) - g.sizes.indexOf(recommended);
  if (d === 0) return '이 몸에 가장 잘 맞는 사이즈예요';
  if (d < 0) return d <= -2 ? '이 몸에는 많이 작아요' : '추천보다 한 치수 작아요';
  return d >= 2 ? '이 몸에는 많이 커요' : '추천보다 한 치수 커요';
}

// 누르면 입고 다시 누르면 벗는다. 같은 종류(상의끼리, 하의끼리)는 바꿔 입는다
export function toggleWorn(garments: FitGarment[], worn: string[], id: string): string[] {
  if (worn.includes(id)) return worn.filter((w) => w !== id);
  const cat = garments.find((g) => g.id === id)?.category;
  return [...worn.filter((w) => garments.find((g) => g.id === w)?.category !== cat), id];
}

// 하의를 먼저 그리고 상의를 위에 겹친다 (상의 밑단이 바지 허리를 덮게)
export function drawOrder(garments: FitGarment[], worn: string[]): FitGarment[] {
  const order: Category[] = ['bottom', 'top'];
  return worn
    .map((id) => garments.find((g) => g.id === id))
    .filter((g): g is FitGarment => !!g)
    .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

// 저장한 키·몸무게에 가장 가까운 마네킹. 성별을 알면 같은 성별 마네킹 중에서 고른다.
// 키 8cm와 몸무게 10kg을 같은 차이로 본다 (키가 비슷해도 몸무게가 많이 다르면 다른 마네킹)
export function nearestBody(bodies: FitBody[], heightCm: number, weightKg: number, sex?: 'm' | 'f'): FitBody {
  const same = sex ? bodies.filter((b) => b.sex === sex) : [];
  const pool = same.length ? same : bodies;
  const d = (b: FitBody) => ((b.heightCm - heightCm) / 8) ** 2 + ((b.weightKg - weightKg) / 10) ** 2;
  return pool.reduce((best, b) => (d(b) < d(best) ? b : best));
}
