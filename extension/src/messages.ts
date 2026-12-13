// 쇼핑몰 화면(content script)과 백그라운드가 주고받는 메시지
import type { ImportRequest } from '../../server/parser/types.ts';

export const IMPORT_MESSAGE = 'ibeobom:import';

export interface ImportMessage {
  type: typeof IMPORT_MESSAGE;
  body: ImportRequest;
}

// 서버 응답 대신 쓰는 상태 번호
export const STATUS_UNREACHABLE = 0; // 서버에 닿지 못함 (서버가 꺼져 있거나 주소가 틀림)
export const STATUS_DISCONNECTED = -1; // 확장 프로그램을 새로 고쳐서 이 탭과 연결이 끊김
// 시간 안에 대답이 없음. 서버에서는 이미 담겼을 수도 있다 (#62 리뷰)
export const STATUS_TIMEOUT = -2;

export interface ImportResult {
  // HTTP 상태 번호, 또는 위의 STATUS_ 값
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
