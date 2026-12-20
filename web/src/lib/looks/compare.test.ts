import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFittingRoomHref,
  formatMeasureText,
  formatSizeDiffText,
} from './compare.ts';

const REAL_TOP_SIZE_TABLE = {
  unit: 'cm',
  rows: [
    {
      size: 'M',
      measurements: [
        { name: '총장', value: 68 },
        { name: '어깨너비', value: 48 },
        { name: '가슴단면', value: 54 },
      ],
    },
    {
      size: 'L',
      measurements: [
        { name: '총장', value: 70 },
        { name: '어깨너비', value: 50 },
        { name: '가슴단면', value: 56.5 },
      ],
    },
  ],
};

test('formatMeasureText: 실제 API 실측표(rows[].measurements[])에서 실측 문자열을 만든다', () => {
  const result = formatMeasureText(REAL_TOP_SIZE_TABLE, 'M', 'top');
  assert.ok(result);
  assert.ok(result.includes('총장 68cm'));
  assert.ok(result.includes('가슴단면 54cm'));
});

test('formatSizeDiffText: 기준 사이즈 대비 선택 사이즈의 실측 차이를 반환한다', () => {
  const garment = {
    sizeTable: REAL_TOP_SIZE_TABLE,
    defaultSize: 'M',
    category: 'top' as const,
  };

  const diff = formatSizeDiffText(garment, 'L', 'M');
  assert.ok(diff);
  assert.ok(diff.startsWith('M 사이즈보다 '));
  assert.ok(diff.includes('총장 +2cm'));
  assert.ok(diff.includes('가슴단면 +2.5cm'));

  assert.equal(formatSizeDiffText(garment, 'M', 'M'), null);
});

test('formatMeasureText: 실측표가 없거나 other 카테고리면 null을 반환한다', () => {
  assert.equal(formatMeasureText(null, 'M', 'top'), null);
  assert.equal(formatMeasureText(REAL_TOP_SIZE_TABLE, 'M', 'other'), null);
});

test('buildFittingRoomHref: 아이템 ID 목록으로 피팅룸 쿼리 링크를 만든다', () => {
  assert.equal(buildFittingRoomHref(['a1', 'b2']), '/fitting-room?items=a1,b2');
  assert.equal(buildFittingRoomHref([]), null);
});