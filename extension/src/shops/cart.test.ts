// 2026-12-14에 무신사·29CM 장바구니 화면에서 본 옵션 글자로 만든 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CART_IMPORT, cartProductUrl, optionCandidates, outcomeOf, pickColor, pickSize, summarize, totalFromSelectAll, uniqueRows, type CartRow } from './cart.ts';

test('옵션 글자: 29CM은 [사이즈] 값만', () => {
  assert.deepEqual(optionCandidates('[컬러]DFGY [사이즈]M'), ['M']);
  assert.deepEqual(optionCandidates('[SIZE] 2 [COLOR] BLACK'), ['2']);
  assert.deepEqual(optionCandidates('[옵션]FREE'), ['FREE']);
  assert.deepEqual(optionCandidates('[컬러]블랙 [기장]롱'), ['블랙', '롱']);
});

test('옵션 글자: 29CM 컬러와 사이즈가 묶인 옵션', () => {
  assert.deepEqual(optionCandidates('[COLOR:SIZE]블랙:M'), ['M']);
  assert.equal(pickSize(optionCandidates('블랙:XL'), ['M', 'L', 'XL']), 'XL');
});

test('옵션 글자: 무신사는 / 로 나누고 수량은 뺀다', () => {
  assert.deepEqual(optionCandidates('M'), ['M']);
  assert.deepEqual(optionCandidates('M / 1개'), ['M']);
  assert.deepEqual(optionCandidates('BLACK / M'), ['BLACK', 'M']);
  assert.deepEqual(optionCandidates(''), []);
});

test('사이즈 고르기: 상품 페이지 사이즈 목록과 맞는 값', () => {
  assert.equal(pickSize(['BLACK', 'm'], ['S', 'M', 'L']), 'M');
  assert.equal(pickSize(['2'], ['1', '2', '3']), '2');
  // 목록에 없으면 비워서 "정보 채우기"로 넘긴다
  assert.equal(pickSize(['XXL'], ['S', 'M']), '');
});

test('사이즈 고르기: 사이즈 목록을 못 읽었으면 후보가 하나일 때만', () => {
  assert.equal(pickSize(['M'], []), 'M');
  assert.equal(pickSize(['BLACK', 'M'], []), '');
  assert.equal(pickSize([], []), '');
});

const row = (productId: string, key = productId): CartRow => ({ shop: 'musinsa', productId, optionText: 'M', key });

test('장바구니 줄: 겹친 줄을 지우고 최대 개수까지만', () => {
  assert.deepEqual(
    uniqueRows([row('1'), row('1'), row('2'), row('1', '1|L')]).map((r) => r.key),
    ['1', '2', '1|L'],
  );
  assert.deepEqual(uniqueRows([row('abc'), row('')]), []);
  const many = Array.from({ length: MAX_CART_IMPORT + 5 }, (_, i) => row(String(i + 1)));
  assert.equal(uniqueRows(many).length, MAX_CART_IMPORT);
});

test('전체 수: 29CM "전체선택 (1/3)"', () => {
  assert.equal(totalFromSelectAll('전체선택 (1/3)'), 3);
  assert.equal(totalFromSelectAll('장바구니 전체선택 (0/12) 선택삭제'), 12);
  assert.equal(totalFromSelectAll('장바구니가 비어 있어요'), null);
});

test('장바구니 줄 → 상품 주소 (주소는 상품 번호로 우리가 만든다)', () => {
  assert.equal(cartProductUrl({ shop: 'musinsa', productId: '6968076', optionText: 'M', key: 'k' }), 'https://www.musinsa.com/products/6968076');
  assert.equal(cartProductUrl({ shop: '29cm', productId: '4136312', optionText: '', key: 'k' }), 'https://www.29cm.co.kr/products/4136312');
});

test('담기 결과 나누기', () => {
  assert.equal(outcomeOf(201, false), 'added');
  assert.equal(outcomeOf(200, false), 'existing');
  assert.equal(outcomeOf(201, true), 'pending');
  assert.equal(outcomeOf(200, true), 'pending');
  assert.equal(outcomeOf(401, false), 'login');
  assert.equal(outcomeOf(500, false), 'failed');
  assert.equal(outcomeOf(0, false), 'failed');
});

test('끝난 뒤 요약 글자', () => {
  assert.equal(summarize(['added', 'added', 'existing']), '2벌 새로 담았어요. 1벌은 이미 있었어요.');
  assert.equal(summarize(['added', 'pending', 'failed']), '1벌 새로 담았어요. 1벌은 정보를 채워야 해요. 1벌은 담지 못했어요.');
  assert.equal(summarize(['login', 'login']), '입어봄에 로그인한 뒤 다시 눌러주세요.');
  assert.equal(summarize(['existing']), '1벌은 이미 있었어요.');
  assert.equal(summarize([]), '담은 옷이 없어요.');
});

test('장바구니 옵션 글자에서 고른 색상을 찾는다', () => {
  const colors = ['블랙', '네이비'];
  assert.equal(pickColor('[컬러]네이비 [사이즈]M', colors), '네이비');
  assert.equal(pickColor('[COLOR:SIZE]블랙:M', colors), '블랙');
  assert.equal(pickColor('네이비 / M', colors), '네이비');
  assert.equal(pickColor('M', colors), '');
  assert.equal(pickColor('[컬러]카키 [사이즈]M', colors), '');
});
