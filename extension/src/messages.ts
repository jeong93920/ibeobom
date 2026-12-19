// 쇼핑몰 화면(content script)과 백그라운드가 주고받는 메시지
import type { ImportRequest, PagePayload } from '../../server/parser/types.ts';
import type { BulkOutcome, CartRow } from './shops/cart.ts';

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

// ── 장바구니 일괄 가져오기 (#25) ──
// 쇼핑몰 장바구니 화면 ↔ 백그라운드: 이름이 BULK_PORT인 연결(port)로 시작 요청과 진행 상황을 주고받는다.
// 연결이 열려 있는 동안은 백그라운드가 잠들지 않는다.
export const BULK_PORT = 'ibeobom:bulk';

export interface BulkStart {
  type: 'start';
  rows: CartRow[];
}

export interface BulkProgress {
  type: 'progress';
  done: number;
  total: number;
  outcome: BulkOutcome;
  name: string;
}

export interface BulkDone {
  type: 'done';
  outcomes: BulkOutcome[];
}

// 백그라운드 → 뒤쪽 탭으로 연 상품 화면: "이 화면을 읽어서 돌려줘"
export const READ_MESSAGE = 'ibeobom:read-page';

export interface ReadMessage {
  type: typeof READ_MESSAGE;
}

export type ReadResult =
  | { ok: true; page: PagePayload }
  | { ok: false; readError: string };
