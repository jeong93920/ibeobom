// 내 마네킹에 이미 입혀 둔 그림을 찾는 규칙. AI 피팅과 저장한 코디 카드가 같이 쓴다.
import type { LookItem } from '../looks/looks.ts';
import { hasMeasures, STANDARD_SIZE } from '../fitting-render/measures.ts';
import { fromLook } from './board.ts';
import { initialWorn, type RoomItem } from './room-items.ts';

/** 아래에 그릴수록 먼저 */
export const LAYER_ORDER = { bottom: 0, top: 1, outer: 2 } as const;

/** 서버의 layerName과 같은 규칙: {장바구니 id}-{대문자 사이즈의 UTF-8 16진수} */
export function layerKey(id: string, size: string): string {
  const hex = Array.from(new TextEncoder().encode(size.trim().toUpperCase()), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${id}-${hex.slice(0, 40)}`;
}

/** 그림을 저장하고 찾을 때 쓰는 사이즈. 실측이 없는 옷은 어느 사이즈든 보통 치수 그림 한 장을 쓴다 */
export const drawnSize = (item: RoomItem, size: string) =>
  item.category && hasMeasures(item.category, item.sizeTable, item.name) ? size : STANDARD_SIZE;

/**
 * 저장한 코디를 마네킹 하나에 입힌 모습. AI를 부르지 않고 이미 있는 그림만 쓴다.
 * - 같은 종류가 여러 벌이면 AI 피팅처럼 첫 번째 옷만 입힌다
 * - 저장한 사이즈의 그림이 없으면 담은 사이즈의 그림을 쓴다
 * - waiting: 아직 입혀 본 적이 없어서 빠진 옷의 수
 */
export function lookFigure(look: LookItem[], items: RoomItem[], layers: Record<string, string>) {
  const { ids, sizes } = fromLook(look, items);
  const worn = initialWorn(items, ids).flatMap((id) => items.find((i) => i.id === id) ?? []);
  const urls = worn
    .filter((i) => i.category)
    .sort((a, b) => LAYER_ORDER[a.category!] - LAYER_ORDER[b.category!])
    .flatMap((i) => {
      const url = [sizes[i.id] ?? i.savedSize, i.savedSize].map((size) => layers[layerKey(i.id, drawnSize(i, size))]).find(Boolean);
      return url ? [url] : [];
    });
  return { ids, urls, waiting: worn.length - urls.length };
}
