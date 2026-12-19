import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compareSizes } from './compare.ts';

import { buildFallbackExplanation, validateExplanation, explainSizeComparison } from './explain.ts';

const result = compareSizes(
  {
    category: 'top',
    unit: 'cm',
    sizes: {
      M: { length: 73, shoulder: 46, chest: 56 },
      L: { length: 78, shoulder: 52, chest: 60 },
    },
  },
  {
    category: 'top',
    measurements: {
      length: 70,
      shoulder: 48,
      chest: 56,
    },
  },
);

const sentences = [
  'M 사이즈가 비교 가능한 실측 항목을 기준으로 가장 가까워요. 실제로 잘 맞는다는 뜻은 아니니 실측 차이를 확인해 주세요.',
  '총장은 기준 옷보다 3cm 길어요.',
  '어깨너비는 기준 옷보다 2cm 좁아요.',
  '가슴단면은 기준 옷과 같아요.',
];

test('계산 결과를 정확한 기본 설명으로 변환한다', () => {
  assert.equal(buildFallbackExplanation(result), sentences.join(' '));
});

test('정상적인 Claude 응답을 허용한다', () => {
  const selected = sentences.slice(0, 3);

  assert.equal(validateExplanation(JSON.stringify(selected), sentences), selected.join(' '));
});

test('AI가 실측 수치를 변경하면 거부한다', () => {
  assert.equal(
    validateExplanation(
      JSON.stringify([sentences[0], '총장은 기준 옷보다 5cm 길어요.']),
      sentences,
    ),
    null,
  );
});

test('AI가 길이 방향을 잘못 설명하면 거부한다', () => {
  assert.equal(
    validateExplanation(
      JSON.stringify([sentences[0], '총장은 기준 옷보다 3cm 짧아요.']),
      sentences,
    ),
    null,
  );
});

test('AI가 추천 사이즈를 변경하면 거부한다', () => {
  assert.equal(
    validateExplanation(JSON.stringify(['L 사이즈가 가장 가까워요.', sentences[1]]), sentences),
    null,
  );
});

test('중복된 설명 문장을 거부한다', () => {
  assert.equal(
    validateExplanation(JSON.stringify([sentences[0], sentences[1], sentences[1]]), sentences),
    null,
  );
});

test('잘못된 JSON 응답을 거부한다', () => {
  assert.equal(validateExplanation('잘못된 응답', sentences), null);
});

test('추천 결과가 누락된 설명을 거부한다', () => {
  assert.equal(validateExplanation(JSON.stringify([sentences[1], sentences[2]]), sentences), null);
});

test('API 키가 없으면 기본 설명을 반환한다', async (t) => {
  const previousKey = process.env.ANTHROPIC_API_KEY;

  t.after(() => {
    if (previousKey === undefined) {
      delete process.env.ANTHROPIC_API_KEY;
    } else {
      process.env.ANTHROPIC_API_KEY = previousKey;
    }
  });

  delete process.env.ANTHROPIC_API_KEY;

  let callCount = 0;

  const mockFetch: typeof fetch = async () => {
    callCount++;
    return new Response(null, { status: 500 });
  };

  const response = await explainSizeComparison(result, mockFetch);

  assert.equal(callCount, 0);
  assert.equal(response.source, 'fallback');
  assert.equal(response.explanation, sentences.join(' '));
});

test('Claude API 정상 응답 및 오류 대응', async (t) => {
  const previousKey = process.env.ANTHROPIC_API_KEY;

  t.after(() => {
    if (previousKey === undefined) {
      delete process.env.ANTHROPIC_API_KEY;
    } else {
      process.env.ANTHROPIC_API_KEY = previousKey;
    }
  });

  process.env.ANTHROPIC_API_KEY = 'test-key';

  const mockFetch: typeof fetch = async () =>
    Response.json({
      content: [
        {
          type: 'text',
          text: JSON.stringify(sentences.slice(0, 3)),
        },
      ],
    });

  const success = await explainSizeComparison(result, mockFetch);

  assert.equal(success.source, 'claude');
  assert.equal(success.explanation, sentences.slice(0, 3).join(' '));

  const invalidFetch: typeof fetch = async () =>
    Response.json({
      content: [
        {
          type: 'text',
          text: JSON.stringify([sentences[0], '총장은 기준 옷보다 9cm 짧아요.']),
        },
      ],
    });

  const invalid = await explainSizeComparison(result, invalidFetch);

  assert.equal(invalid.source, 'fallback');
  assert.equal(invalid.explanation, sentences.join(' '));

  const errorFetch: typeof fetch = async () => new Response(null, { status: 500 });

  const failure = await explainSizeComparison(result, errorFetch);

  assert.equal(failure.source, 'fallback');
});

test('실측 차이가 큰 경우에도 실제 착용 적합성을 보장하지 않는다', () => {
  const result = compareSizes(
    {
      category: 'top',
      unit: 'cm',
      sizes: {
        M: { length: 90, chest: 75 },
        L: { length: 95, chest: 80 },
      },
    },
    {
      category: 'top',
      measurements: { length: 70, chest: 56 },
    },
  );

  const explanation = buildFallbackExplanation(result);

  assert.equal(result.recommendedSize, 'M');
  assert.ok(explanation.includes('실제로 잘 맞는다는 뜻은 아니니'));
});

test('AI가 추천 결과의 주의 문구를 삭제하면 거부한다', () => {
  assert.equal(
    validateExplanation(
      JSON.stringify(['M 사이즈가 비교 가능한 실측 항목을 기준으로 가장 가까워요.', sentences[1]]),
      sentences,
    ),
    null,
  );
});
