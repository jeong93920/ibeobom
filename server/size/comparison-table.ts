import type { RawSizeTable } from '../parser/types.ts';
import type { CartItem, Product } from '../../shared/types.ts';

import { effectiveItem, sameSize } from '../../shared/effective-item.ts';

type ProductInput = Pick<
  Product,
  'name' | 'brand' | 'category' | 'images' | 'size_table' | 'info_status'
>;

type CartItemInput = Pick<CartItem, 'selected_size' | 'overrides'>;

export interface ComparisonTableResult {
  category: Product['category'];
  sizeTable: RawSizeTable | null;
}

// 사이즈 비교에 사용할 전체 실측표 구성 (#16)
// #27의 사용자 수정값 처리 규칙을 재사용한다.
export function buildComparisonTable(
  product: ProductInput,
  item?: CartItemInput,
): ComparisonTableResult {
  // 장바구니 항목이 없으면 상품 원본 데이터를 사용한다.
  if (!item) {
    return {
      category: product.category,
      sizeTable: product.size_table,
    };
  }

  const effective = effectiveItem(item, product);

  const originalTable = product.size_table;
  const effectiveTable = effective.sizeTable;

  // 상품 종류가 변경되면 기존 종류의 실측표를 재사용하지 않는다.
  // 종류를 모르던 상품(other)에 종류만 채운 것은 변경이 아니므로 쇼핑몰 실측표를 그대로 쓴다.
  // 현재 사이즈에 적용되는 사용자 입력값만 허용한다.
  if (product.category !== 'other' && effective.category !== product.category) {
    return {
      category: effective.category,
      sizeTable: effectiveTable && effectiveTable !== originalTable ? effectiveTable : null,
    };
  }

  // 원본 실측표가 없다면 사용자가 직접 입력한 표를 사용한다.
  if (!originalTable) {
    return {
      category: effective.category,
      sizeTable: effectiveTable,
    };
  }

  // 사용자 수정 실측값이 적용되지 않은 경우 원본 표를 유지한다.
  if (!effectiveTable || effectiveTable === originalTable) {
    return {
      category: effective.category,
      sizeTable: originalTable,
    };
  }

  // 원본 실측표를 변경하지 않도록 새로운 배열을 생성한다.
  const rows = [...originalTable.rows];

  for (const effectiveRow of effectiveTable.rows) {
    const index = rows.findIndex((row) => sameSize(row.size, effectiveRow.size));

    if (index >= 0) {
      // 사용자가 수정한 사이즈 행만 교체한다.
      rows[index] = {
        ...effectiveRow,
        size: rows[index].size,
      };
    } else {
      // 원본에 없는 사이즈라면 새로운 행으로 추가한다.
      rows.push(effectiveRow);
    }
  }

  return {
    category: effective.category,
    sizeTable: {
      unit: 'cm',
      rows,
    },
  };
}
