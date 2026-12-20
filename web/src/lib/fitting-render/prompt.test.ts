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

test('색상을 골랐을 때만 그 색으로 그리라고 적는다', () => {
  const plain = renderPrompt('top', '니트', 170, { hem: 80 });
  assert.equal(renderPrompt('top', '니트', 170, { hem: 80 }, ''), plain);
  const navy = renderPrompt('bottom', '바지', 170, { hem: 5, waist: 95 }, '네이비"\n');
  assert.ok(navy.includes('in the color "네이비"'));
  // '사진과 같은 색'이 남아 있으면 앞뒤 말이 달라서 Gemini가 그림을 안 주는 일이 잦다
  for (const kind of ['top', 'bottom'] as const) {
    const p = renderPrompt(kind, '옷', 170, { hem: 80, waist: 95 }, '레드');
    assert.ok(!p.includes('color of image 2') && !p.includes('fabric, color,'));
    assert.equal(p.split('"레드"').length - 1, 2);
  }
});

test('코드로 적힌 색은 보내지 않고 사진 속 색으로 입힌다', () => {
  const at = (color: string) => renderPrompt('top', '플리스', 170, { hem: 80 }, color);
  for (const code of ['CNGR', 'OLNA', 'BLKP', 'DFGY', 'PBSU', '01', 'WASHED']) assert.equal(at(code), at(''), code);
  for (const name of ['네이비', 'MELANGE GREY', 'LIGHT BLUE', 'RED', 'Stone beige', '(기모)블랙(Black)']) assert.ok(at(name).includes(`"${name}"`), name);
});
