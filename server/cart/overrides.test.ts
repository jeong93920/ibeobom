import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OverrideError, parseOverrideRequest } from './overrides.ts';

const product = { images: ['https://img/a.jpg', 'https://img/b.jpg'], options: ['S', 'M', 'L'] };
const noOptions = { images: [], options: [] };

const fails = (body: unknown, p = product) => assert.throws(() => parseOverrideRequest(body, p), OverrideError);

test('채운 값을 정리해서 돌려준다', () => {
  const r = parseOverrideRequest(
    {
      overrides: {
        name: '  와이드 카고 팬츠 ',
        category: 'bottom',
        imageUrl: 'https://img/b.jpg',
        measurements: [{ name: ' 총장 ', value: 105.04 }, { name: '허리단면', value: 40, basis: 'flat' }],
      },
      selectedSize: ' m ',
    },
    product,
  );
  assert.deepEqual(r, {
    overrides: {
      name: '와이드 카고 팬츠',
      category: 'bottom',
      imageUrl: 'https://img/b.jpg',
      measurements: [{ name: '총장', value: 105 }, { name: '허리단면', value: 40, basis: 'flat' }],
      measurementsSize: 'M',
    },
    // 목록에 있는 표기 그대로
    selectedSize: 'M',
  });
});

test('실측은 저장되는 사이즈의 것으로 적어 둔다', () => {
  const m = [{ name: '총장', value: 70 }];
  // 사이즈를 안 보내면 지금 장바구니 사이즈
  assert.equal(parseOverrideRequest({ overrides: { measurements: m } }, product, 'L').overrides.measurementsSize, 'L');
  // 실측이 없으면 적지 않는다
  assert.equal(parseOverrideRequest({ overrides: {}, selectedSize: 'S' }, product, 'L').overrides.measurementsSize, undefined);
  // 사용자가 보낸 값은 받지 않는다
  fails({ overrides: { measurements: m, measurementsSize: 'XL' } });
});

test('빈 값은 안 채운 것으로 본다 (고친 값 지우기)', () => {
  const r = parseOverrideRequest({ overrides: { name: '', category: '', imageUrl: '', measurements: [] } }, product);
  assert.deepEqual(r, { overrides: {} });
});

test('사이즈 목록이 없으면 직접 입력한 사이즈를 받는다 (29CM 컬러+사이즈 상품)', () => {
  const r = parseOverrideRequest({ overrides: {}, selectedSize: '00S' }, noOptions);
  assert.equal(r.selectedSize, '00S');
});

test('사이즈 목록이 있으면 그 밖의 사이즈는 받지 않는다', () => {
  fails({ overrides: {}, selectedSize: 'XXL' });
});

test('상품 이미지가 아닌 주소는 받지 않는다', () => {
  fails({ overrides: { imageUrl: 'https://evil.example/x.jpg' } });
});

test('형식이 틀린 본문은 받지 않는다', () => {
  fails(null);
  fails({});
  fails({ overrides: [] });
  fails({ overrides: { unknownField: 1 } });
  fails({ overrides: { name: 3 } });
  fails({ overrides: { category: 'shoes' } });
  fails({ overrides: { name: 'a'.repeat(101) } });
});

test('실측값 검사', () => {
  fails({ overrides: { measurements: [{ name: '총장', value: 0 }] } });
  fails({ overrides: { measurements: [{ name: '총장', value: 301 }] } });
  fails({ overrides: { measurements: [{ name: '총장', value: '70' }] } });
  fails({ overrides: { measurements: [{ name: '총장', value: Number.NaN }] } });
  fails({ overrides: { measurements: [{ name: '', value: 70 }] } });
  fails({ overrides: { measurements: [{ name: '총장', value: 70 }, { name: '총장', value: 71 }] } });
  fails({ overrides: { measurements: [{ name: '총장', value: 70, basis: 'round' }] } });
  fails({ overrides: { measurements: Array.from({ length: 21 }, (_, i) => ({ name: `항목${i}`, value: 10 })) } });
});

test('오류 문구는 화면에 그대로 보여 줄 수 있는 한국어다', () => {
  try {
    parseOverrideRequest({ overrides: { measurements: [{ name: '총장', value: 500 }] } }, product);
    assert.fail();
  } catch (e) {
    assert.ok(e instanceof OverrideError);
    assert.equal(e.message, '총장은(는) 0보다 크고 300cm 이하인 숫자로 입력해 주세요.');
  }
});

test('색상을 저장하고, 비우면 지운다', () => {
  const p = { images: [], options: [] };
  assert.deepEqual(parseOverrideRequest({ overrides: { color: ' 네이비 ' } }, p).overrides, { color: '네이비' });
  assert.deepEqual(parseOverrideRequest({ overrides: { color: '' } }, p).overrides, {});
  assert.throws(() => parseOverrideRequest({ overrides: { color: 3 } }, p), OverrideError);
  // 색상 목록은 쇼핑몰에서 읽은 값만 쓴다
  assert.throws(() => parseOverrideRequest({ overrides: { colors: ['블랙'] } }, p), OverrideError);
});
