// 코디 보드: 옷을 바닥에 펼쳐 놓듯 늘어놓을 때의 자리와 크기를 계산한다.
// 자리는 보드 크기에 대한 %(옷의 가운데 점), 크기는 실측 총장(cm)으로 정해서 사이즈를 바꾸면 옷도 커지거나 작아진다.
import type { GarmentCategory } from '../../../../shared/size-types.ts';
import type { LookItem } from '../looks/looks.ts';
import type { RoomItem } from './room-items.ts';

export interface Spot {
  x: number;
  y: number;
  /** 손으로 키우거나 줄인 배율. 없으면 1 (실측대로) */
  scale?: number;
}

/** 보드 세로 길이를 몇 cm로 볼지 */
export const BOARD_CM = 190;
/** 총장 실측이 없을 때 쓰는 길이 */
const DEFAULT_LENGTH: Record<GarmentCategory, number> = { top: 68, outer: 72, bottom: 102 };
/** 종류가 없는 상품은 실측이 없어서 긴 쪽을 이 길이로 놓는다. 가방은 끈까지 나와서 모자·양말·신발보다 크다 */
const OTHER_LENGTH = { bag: 52, small: 34 };
const BAG = /가방|백팩|[가-힣]백(?![가-힣])|bag/i;
/** 옷이 보드 밖으로 나가서 못 잡게 되지 않도록 가운데 점이 머무는 범위 */
const EDGE = 8;
/** 상의가 세 벌부터는 양 끝 옷이 보드 밖으로 잘린다. 소매까지 들어오게 하는 자리 (휴대폰 보드 기준) */
const UPPER_EDGE = 24;

const clamp = (v: number) => Math.min(100 - EDGE, Math.max(EDGE, v));

/** 옷 사진의 높이(보드 높이의 %). ratio는 사진의 가로/세로 */
export function boardHeight(item: Pick<RoomItem, 'category' | 'sizeTable' | 'name'>, size: string, ratio = 1): number {
  if (!item.category) {
    const long = BAG.test(item.name) ? OTHER_LENGTH.bag : OTHER_LENGTH.small;
    return (long / Math.max(1, ratio) / BOARD_CM) * 100;
  }
  const row = item.sizeTable?.sizes[size] as Record<string, number | undefined> | undefined;
  const cm = row?.length || DEFAULT_LENGTH[item.category];
  return (cm / BOARD_CM) * 100;
}

type Laid = Pick<RoomItem, 'id' | 'category' | 'sizeTable' | 'name'>;

/** 긴 코트처럼 큰 옷도 위아래가 잘리지 않는 세로 자리. 사이즈를 바꿔도 괜찮도록 가장 긴 사이즈로 본다 */
function insideY(item: Laid, y: number): number {
  const sizes = Object.keys(item.sizeTable?.sizes ?? {});
  const half = Math.max(...[...sizes, ''].map((size) => boardHeight(item, size))) / 2 + 1;
  return half >= 50 ? 50 : Math.min(100 - half, Math.max(half, y));
}

/** 처음 놓는 자리: 상의와 아우터는 윗줄, 하의는 아랫줄에 고르게 나눈다 */
export function autoSpots(items: Laid[]): Record<string, Spot> {
  const spots: Record<string, Spot> = {};
  const lay = (row: Laid[], y: number, edge = 0) =>
    row.forEach((item, i) => {
      const even = ((i + 0.5) / row.length) * 100;
      const x = 50 / row.length >= edge ? even : edge + (i / (row.length - 1)) * (100 - 2 * edge);
      spots[item.id] = { x, y: insideY(item, y) };
    });
  const bottoms = items.filter((i) => i.category === 'bottom');
  const uppers = items.filter((i) => i.category !== 'bottom');
  // 한 줄만 있으면 가운데에 놓는다
  lay(uppers, bottoms.length ? 25 : 50, UPPER_EDGE);
  lay(bottoms, uppers.length ? 70 : 50);
  return spots;
}

/** 끌어서 옮긴 만큼(보드 크기에 대한 %) 더한다 */
export function moveSpot(from: Spot, dx: number, dy: number): Spot {
  return { ...from, x: clamp(from.x + dx), y: clamp(from.y + dy) };
}

const MIN_SCALE = 0.4;
const MAX_SCALE = 1.6;

/** 옷 크기를 times배로 바꾼다. 너무 작아서 못 잡거나 보드를 덮지 않게 범위를 둔다 */
export function resizeSpot(from: Spot, times: number): Spot {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (from.scale ?? 1) * times));
  return Number.isFinite(scale) ? { ...from, scale } : from;
}

/** 새로 살 옷(장바구니)과 가진 옷(옷장)을 나눠 세고, 새로 사는 금액만 더한다 */
export function boardSummary(items: Pick<RoomItem, 'source' | 'price'>[]) {
  const buying = items.filter((i) => i.source === 'cart');
  return {
    buying: buying.length,
    owned: items.length - buying.length,
    total: buying.reduce((sum, i) => sum + (i.price ?? 0), 0),
  };
}

/** 저장할 코디 (POST /api/looks) */
export function toLookItems(items: RoomItem[], sizeOf: (item: RoomItem) => string): LookItem[] {
  return items.map((item, layer) => {
    const size = sizeOf(item);
    return {
      item_id: item.id,
      category: item.category ?? 'other',
      layer,
      source: item.source,
      ...(size ? { selected_size: size } : {}),
    };
  });
}

/** 저장한 코디를 펼친다. 그 사이 지운 옷은 missing으로 센다 */
export function fromLook(look: LookItem[], items: RoomItem[]) {
  const found = [...look]
    .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0))
    .filter((l) => items.some((i) => i.id === l.item_id));
  return {
    ids: found.map((l) => l.item_id),
    sizes: Object.fromEntries(found.flatMap((l) => (l.selected_size ? [[l.item_id, l.selected_size]] : []))),
    missing: look.length - found.length,
  };
}
