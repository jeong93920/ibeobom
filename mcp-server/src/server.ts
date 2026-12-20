// 입어봄 MCP 서버 (#30, F-50): AI가 내 장바구니와 옷장을 보고 코디를 만들고 사이즈를 비교한다.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { compareSizes } from '../../server/size/compare.ts';
import { buildFallbackExplanation } from '../../server/size/explain.ts';
import {
  LOOK_ITEMS_MAX_COUNT,
  LOOK_NAME_MAX_LENGTH,
  validateLookInput,
} from '../../web/src/lib/looks/looks.ts';
import type { Garment, Measurements } from './garments.ts';
import { UserError, type Store } from './store.ts';

const CATEGORY_LABEL = { top: '상의', bottom: '하의', outer: '아우터', other: '종류 모름' };
const kindOf = (category: Garment['category']) => (category === 'bottom' ? 'bottom' : 'top');

function summary(g: Garment) {
  return {
    item_id: g.id,
    name: g.name,
    brand: g.brand,
    category: CATEGORY_LABEL[g.category],
    size: g.size,
    ...(g.source === 'cart' ? { price: g.price, shop: g.shop, url: g.url } : {}),
    measurements_cm: g.measurements,
  };
}

const ok = (value: object) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
});

async function run(work: () => Promise<object>) {
  try {
    return ok(await work());
  } catch (e) {
    // 예상하지 못한 오류의 자세한 내용은 AI에게 보내지 않고 로그로만 남긴다
    if (!(e instanceof UserError)) console.error(e);
    const text = e instanceof UserError ? e.message : '요청을 처리하지 못했어요.';
    return { isError: true, content: [{ type: 'text' as const, text }] };
  }
}

const itemsLink = (page: string, items: Garment[]) =>
  `${page}?items=${items.map((g) => encodeURIComponent(g.id)).join(',')}`;

/** 내 마네킹에 AI로 입혀 볼 링크 (#124). AI 피팅은 상의·하의·아우터만 입힐 수 있다 */
function tryOn(items: Garment[], siteUrl: string) {
  const wearable = items.filter((g) => g.category !== 'other');
  const skipped = items.filter((g) => g.category === 'other');
  return {
    ...(wearable.length ? { try_on_url: itemsLink(`${siteUrl}/ai-fitting`, wearable) } : {}),
    ...(skipped.length ? { not_in_try_on: skipped.map((g) => g.name) } : {}),
    ...(wearable.some((g) => g.uploaded)
      ? {
          try_on_note:
            '직접 올린 옷은 AI 피팅 화면에서 사용자가 그 옷을 누르고 동의해야 입혀져요. 동의하면 배경을 지운 사진이 구글 AI로 가요.',
        }
      : {}),
  };
}

export function createServer(store: Store, siteUrl: string): McpServer {
  const server = new McpServer({ name: 'ibeobom', version: '1.0.0' });

  async function allGarments(): Promise<Garment[]> {
    const [cart, closet] = await Promise.all([store.cart(), store.closet()]);
    return [...cart, ...closet];
  }
  function pick(items: Garment[], id: string): Garment {
    const found = items.find((i) => i.id === id);
    if (!found) {
      throw new UserError(
        `장바구니나 옷장에 없는 옷이에요: ${id}. list_cart나 list_closet의 item_id를 써 주세요.`,
      );
    }
    return found;
  }

  server.registerTool(
    'list_cart',
    {
      title: '장바구니 보기',
      description:
        '사용자가 무신사·29CM에서 담은, 아직 사지 않은 옷 목록. 고른 사이즈, 가격, 실측(cm)이 있다.',
      annotations: { readOnlyHint: true },
    },
    () =>
      run(async () => {
        const items = await store.cart();
        return {
          count: items.length,
          total_price: items.reduce((sum, i) => sum + (i.price ?? 0), 0),
          items: items.map(summary),
        };
      }),
  );

  server.registerTool(
    'list_closet',
    {
      title: '내 옷장 보기',
      description: '사용자가 이미 가진 옷 목록. 산 옷과 사진을 직접 올린 옷이 함께 있다.',
      annotations: { readOnlyHint: true },
    },
    () =>
      run(async () => {
        const items = await store.closet();
        return { count: items.length, items: items.map(summary) };
      }),
  );

  server.registerTool(
    'make_outfit',
    {
      title: '코디 만들기',
      description:
        '고른 옷들을 하나의 코디로 묶어 사용자의 입어봄 계정에 저장하고 링크를 준다. ' +
        'open_url은 코디 보드, try_on_url은 사용자의 마네킹에 AI로 입혀 보는 화면이다. ' +
        '먼저 list_cart와 list_closet으로 옷을 확인하고, 사용자가 원하는 상황에 맞는 item_id를 고른다.',
      inputSchema: {
        name: z.string().min(1).max(LOOK_NAME_MAX_LENGTH).describe('코디 이름. 예: 출근룩'),
        item_ids: z
          .array(z.string())
          .min(1)
          .max(LOOK_ITEMS_MAX_COUNT)
          .describe('list_cart나 list_closet에서 받은 item_id'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    ({ name, item_ids }) =>
      run(async () => {
        const all = await allGarments();
        const items = [...new Set(item_ids)].map((id) => pick(all, id));
        const look = validateLookInput({
          name,
          items: items.map((g, layer) => ({
            item_id: g.id,
            category: g.category,
            layer,
            source: g.source,
            ...(g.size ? { selected_size: g.size } : {}),
          })),
        });
        if ('error' in look) throw new UserError(look.error);
        await store.saveLook(look.data.name, look.data.items);
        const buying = items.filter((g) => g.source === 'cart');
        return {
          saved: look.data.name,
          items: items.map((g) => ({
            name: g.name,
            size: g.size,
            from: g.source === 'cart' ? '장바구니' : '내 옷장',
          })),
          price_to_buy: buying.reduce((sum, g) => sum + (g.price ?? 0), 0),
          open_url: itemsLink(`${siteUrl}/fitting-room`, items),
          ...tryOn(items, siteUrl),
        };
      }),
  );

  server.registerTool(
    'compare_size',
    {
      title: '내 옷 기준으로 사이즈 비교',
      description:
        '장바구니 옷의 사이즈마다 사용자의 잘 맞는 옷과 실측 차이(cm)를 계산하고 가장 가까운 사이즈를 알려 준다. ' +
        '기본은 등록해 둔 기준 옷과 비교한다. closet_item_id를 주면 그 옷장 옷과 비교한다. ' +
        '숫자는 계산된 값이니 바꾸지 말고 그대로 전한다.',
      inputSchema: {
        item_id: z.string().describe('list_cart의 item_id'),
        closet_item_id: z
          .string()
          .optional()
          .describe('비교할 내 옷장 옷의 item_id. 실측이 있어야 한다'),
      },
      annotations: { readOnlyHint: true },
    },
    ({ item_id, closet_item_id }) =>
      run(async () => {
        const item = pick(await store.cart(), item_id);
        if (item.category === 'other') {
          throw new UserError(
            '옷 종류를 몰라서 비교할 수 없어요. 장바구니에서 정보를 채워 주세요.',
          );
        }
        if (!item.table) throw new UserError('이 상품은 실측표가 없어서 비교할 수 없어요.');
        const kind = kindOf(item.category);

        let measurements: Measurements | null;
        let comparedWith = '등록한 기준 옷';
        if (closet_item_id) {
          const mine = pick(await store.closet(), closet_item_id);
          if (mine.category === 'other' || kindOf(mine.category) !== kind) {
            throw new UserError('상의는 상의끼리, 하의는 하의끼리만 비교할 수 있어요.');
          }
          measurements = mine.measurements;
          comparedWith = mine.size ? `${mine.name} (${mine.size})` : mine.name;
          if (!measurements) throw new UserError('고른 옷장 옷에 실측이 없어서 비교할 수 없어요.');
        } else {
          measurements = await store.reference(kind);
          if (!measurements) {
            throw new UserError(
              '등록한 기준 옷이 없어요. closet_item_id로 잘 맞는 옷장 옷을 골라 비교할 수 있어요.',
            );
          }
        }

        const result = compareSizes(item.table, { category: kind, measurements });
        return {
          item: item.name,
          chosen_size: item.size,
          compared_with: comparedWith,
          recommended_sizes: result.recommendedSizes,
          explanation: buildFallbackExplanation(result),
          sizes: result.comparisons.map((c) => ({
            size: c.size,
            difference_cm: Object.fromEntries(c.differences.map((d) => [d.label, d.differenceCm])),
          })),
        };
      }),
  );

  return server;
}
