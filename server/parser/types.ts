import type { ShopType } from '../../shared/types.ts';

// 실측 너비의 측정 기준 (C의 shared/size-types.ts와 같은 값)
export type MeasurementBasis = 'flat' | 'circumference';

// 쇼핑몰 실측표 원본. 공통 형식 변환은 C의 normalizeSizeTable이 한다.
// rows 모양은 normalizeSizeTable 입력과 같게 맞췄다.
export interface RawSizeTable {
  unit: 'cm';
  rows: {
    size: string;
    measurements: { name: string; value: number; basis?: MeasurementBasis }[];
  }[];
}

// 확장 프로그램이 상품 화면에서 읽어 보내는 정보
export interface PagePayload {
  name: string;
  brand: string;
  price: number;
  images: string[];
  // 화면에 보이는 카테고리 경로. 예: "상의 > 반소매 티셔츠"
  categoryText?: string;
  options: string[];
  // 색상이 두 개 이상인 상품의 색상 이름
  colors?: string[];
  sizeTable: RawSizeTable | null;
}

// POST /api/products/import 요청 본문
export interface ImportRequest {
  // 상품 링크. 앱 공유 문구를 통째로 붙여넣어도 된다.
  url: string;
  // 확장 프로그램에서 보낼 때만 있음
  page?: PagePayload;
  selectedSize?: string;
  selectedColor?: string;
  // 확장 프로그램이 화면을 못 읽어서 링크만 보낼 때, 못 읽은 이유 (#27 실패 기록용)
  readError?: string;
}

export type ProductCategory = 'top' | 'bottom' | 'outer' | 'other';

// pending: 링크만 받아서 상품 번호만 아는 상태 ("정보 대기 중").
//   모바일에서 무신사 링크를 담으면 서버가 무신사 페이지를 열 수 없어서 이 상태가 된다 (#3).
//   PC 확장 프로그램이 나중에 사용자 브라우저로 페이지를 읽어 채운다.
// ready: 이름, 이미지, 실측표까지 있는 상태
export type InfoStatus = 'pending' | 'ready';

// products 테이블에 넣을 값 (id, cutout_image_path, updated_at 제외)
export interface ImportedProduct {
  info_status: InfoStatus;
  shop: ShopType;
  shop_product_id: string;
  url: string;
  name: string;
  brand: string;
  price: number;
  images: string[];
  category: ProductCategory;
  options: string[];
  size_table: RawSizeTable | null;
}

export interface ProductRef {
  shop: ShopType;
  productId: string;
  canonicalUrl: string;
}

export type ImportErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_URL'
  | 'UNSUPPORTED_SHOP'
  | 'NOT_PRODUCT_PAGE'
  | 'SHORT_LINK_FAILED'
  | 'NEEDS_PAGE_DATA'
  | 'INVALID_PAGE_DATA'
  | 'NOT_IMPLEMENTED';

const STATUS: Record<ImportErrorCode, number> = {
  INVALID_REQUEST: 400,
  INVALID_URL: 400,
  UNSUPPORTED_SHOP: 400,
  NOT_PRODUCT_PAGE: 400,
  SHORT_LINK_FAILED: 422,
  NEEDS_PAGE_DATA: 422,
  INVALID_PAGE_DATA: 422,
  NOT_IMPLEMENTED: 501,
};

// 사용자에게 그대로 보여줄 수 있는 메시지를 담는 오류
export class ImportError extends Error {
  code: ImportErrorCode;
  status: number;

  constructor(code: ImportErrorCode, message: string) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
    this.status = STATUS[code];
  }
}
