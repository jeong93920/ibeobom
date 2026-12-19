import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heightText, renderPrompt } from './prompt.ts';

test('상의 밑단은 가랑이 기준으로 말한다', () => {
  assert.equal(heightText('top', 175, { hem: 175 * 0.47 + 10 }).hem, 'the bottom hem ends about 10 cm above the crotch');
  assert.equal(heightText('top', 175, { hem: 175 * 0.47 + 1 }).hem, 'the bottom hem ends at the crotch');
});

test('바지 허리선은 배꼽, 밑단은 무릎·발목 기준', () => {
  const t = heightText('bottom', 175, { waist: 175 * 0.6 - 6, hem: 2 });
  assert.equal(t.waist, 'the top edge of the waistband sits about 6 cm below the navel');
  assert.equal(t.hem, 'the hems reach the floor, covering the top of the feet');
  assert.match(heightText('bottom', 175, { waist: 100, hem: 60 }).hem, /above the middle of the knee/);
});

test('상품 이름의 줄바꿈과 중괄호는 지운다', () => {
  const p = renderPrompt('top', '셔츠\n{hem}', 170, { hem: 80 });
  assert.ok(p.includes('셔츠  hem'));
  assert.ok(!p.includes('{'));
});
