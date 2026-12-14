// 담기 실패 기록 (#27): 무엇을 import_failures에 남길지 정한다.
//
// 담기 자체가 실패한 경우뿐 아니라, 담기는 됐지만 정보가 빠진 경우(사이즈 목록, 실측표, 이미지)도 남긴다.
// 원래 링크는 남기지 않는다 (공유 링크에 공유한 사람 아이디가 들어 있음, #3). 쇼핑몰과 상품 번호만.

import type { ImportResult } from './import.ts';
import type { ImportError } from './types.ts';

export type FailureStage = 'link' | 'extension' | 'server_fetch' | 'cutout' | 'normalize';

export interface ImportFailure {
  shop: string;
  shop_product_id: string | null;
  stage: FailureStage;
  reason: string;
}

/** 담기가 끝난 결과에서 남길 실패 목록 */
export function failuresFromImport(result: ImportResult): ImportFailure[] {
  const { product, source } = result;
  const base = { shop: product.shop, shop_product_id: product.shop_product_id };
  const out: ImportFailure[] = [];

  if (result.readError) {
    out.push({ ...base, stage: 'extension', reason: `화면 읽기 실패: ${result.readError}` });
  }
  if (result.fetchError) {
    out.push({ ...base, stage: 'server_fetch', reason: `29CM 페이지 읽기 실패: ${result.fetchError}` });
  }
  if (product.info_status === 'pending' && !result.readError && !result.fetchError) {
    out.push({
      ...base,
      stage: 'link',
      reason: product.shop === 'musinsa' ? '링크만 받음 (무신사는 서버가 읽지 않음)' : '링크만 받음',
    });
  }

  if (product.info_status === 'ready') {
    // 정보는 읽었지만 빠진 것. 어디서 읽었는지에 따라 단계를 나눈다
    const stage: FailureStage = source === 'server_fetch' ? 'server_fetch' : 'extension';
    if (!product.images.length) out.push({ ...base, stage, reason: '이미지 없음' });
    if (!product.options.length) out.push({ ...base, stage, reason: '사이즈 목록 없음' });
    if (!product.size_table) out.push({ ...base, stage, reason: '실측표 없음' });
    if (product.category === 'other') out.push({ ...base, stage, reason: '옷 종류를 못 정함' });
  }
  return out;
}

/** 담기 API가 오류로 끝났을 때 남길 실패. 요청 형식 오류는 사용자 문제가 아니라 남기지 않는다 */
export function failureFromError(error: ImportError): ImportFailure | null {
  if (error.code === 'INVALID_REQUEST') return null;
  return {
    shop: 'unknown',
    shop_product_id: null,
    stage: error.code === 'INVALID_PAGE_DATA' ? 'extension' : 'link',
    reason: `${error.code}: ${error.message}`.slice(0, 300),
  };
}
