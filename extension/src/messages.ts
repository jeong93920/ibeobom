// 쇼핑몰 화면(content script)과 백그라운드가 주고받는 메시지
import type { ImportRequest } from '../../server/parser/types.ts';

export const IMPORT_MESSAGE = 'ibeobom:import';

export interface ImportMessage {
  type: typeof IMPORT_MESSAGE;
  body: ImportRequest;
}

export interface ImportResult {
  // 0이면 서버에 닿지 못함 (서버가 꺼져 있거나 주소가 틀림)
  status: number;
  data: {
    error?: { code: string; message: string };
    product?: { id: string; name: string; brand: string; images: string[]; url: string; info_status: string };
    // 서버가 장바구니에 저장한 값. 사이즈는 서버가 앞뒤 공백을 지우는 등 보낸 값과 다를 수 있다
    cartItem?: { id: string; selected_size: string };
  } | null;
}

// 사이드 패널의 "최근 담은 옷" (chrome.storage.local에 저장)
export const RECENT_KEY = 'recentImports';
export const RECENT_MAX = 20;

export interface RecentImport {
  productId: string;
  name: string;
  brand: string;
  image: string | null;
  size: string;
  url: string;
  pending: boolean;
  at: number;
}
