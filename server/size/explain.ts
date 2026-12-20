import type { SizeComparisonResult, MeasurementDifference } from './compare.ts';

export interface SizeExplanation {
  explanation: string;
  source: 'claude' | 'fallback';
}

const API_URL = 'https://api.anthropic.com/v1/messages';

const SYSTEM_PROMPT = `
당신은 온라인 의류 쇼핑 서비스의 사이즈 설명 도우미입니다.

전달받은 설명 문장 중 사용자에게 가장 유용한 문장을
최대 3개 선택하여 순서대로 반환하세요.

규칙:
1. 문장을 수정하거나 새로운 문장을 만들지 마세요.
2. 숫자와 추천 사이즈를 변경하지 마세요.
3. 응답은 JSON 문자열 배열로만 반환하세요.
4. 마크다운 코드 블록을 사용하지 마세요.
5. 첫 번째 문장인 추천 결과는 반드시 포함하세요.
6. 동일한 문장을 중복 선택하지 마세요.
`;

function describeDifference(item: MeasurementDifference): string {
  const { key, label, differenceCm } = item;

  // 한글 받침 유무에 따라 조사 은/는을 구분한다.
  const lastChar = label.charCodeAt(label.length - 1);
  const hasBatchim = (lastChar - 0xac00) % 28 !== 0;
  const particle = hasBatchim ? '은' : '는';
  const subject = `${label}${particle}`;

  if (differenceCm === 0) {
    return `${subject} 기준 옷과 같아요.`;
  }

  const isLength = key === 'length' || key === 'sleeve' || key === 'rise';

  const direction =
    differenceCm > 0 ? (isLength ? '길어요' : '넓어요') : isLength ? '짧아요' : '좁아요';

  return `${subject} 기준 옷보다 ${Math.abs(differenceCm)}cm ${direction}.`;
}

// 계산 결과를 기반으로 검증된 설명 문장 목록을 생성한다.
function buildExplanationSentences(result: SizeComparisonResult): string[] {
  if (result.recommendedSize === null) {
    return ['비교 가능한 실측 정보가 부족해 사이즈를 추천하기 어려워요.'];
  }

  const recommended = result.comparisons.find((item) => item.size === result.recommendedSize);

  if (!recommended) {
    return ['추천 사이즈의 실측 정보를 확인하기 어려워요.'];
  }

  const summary =
    result.recommendedSizes.length > 1
      ? `${result.recommendedSizes.join(', ')} 사이즈가 비교 가능한 실측 항목을 기준으로 가장 가까워요. 실제로 잘 맞는다는 뜻은 아니니 실측 차이를 확인해 주세요. 아래 실측 차이는 ${recommended.size} 사이즈 기준이에요.`
      : `${recommended.size} 사이즈가 비교 가능한 실측 항목을 기준으로 가장 가까워요. 실제로 잘 맞는다는 뜻은 아니니 실측 차이를 확인해 주세요.`;

  return [summary, ...recommended.differences.map(describeDifference)];
}

// API 호출 실패 시 사용할 기본 설명
export function buildFallbackExplanation(result: SizeComparisonResult): string {
  return buildExplanationSentences(result).join(' ');
}

// Claude 응답이 코드에서 생성한 설명과 일치하는지 검증한다.
export function validateExplanation(response: string, allowedSentences: string[]): string | null {
  try {
    const selected: unknown = JSON.parse(response);

    if (!Array.isArray(selected) || selected.length === 0 || selected.length > 3) {
      return null;
    }

    if (
      selected.some(
        (sentence) => typeof sentence !== 'string' || !allowedSentences.includes(sentence),
      )
    ) {
      return null;
    }

    // 추천 결과는 반드시 첫 번째에 포함되어야 한다.
    if (selected[0] !== allowedSentences[0]) {
      return null;
    }

    // 실측 설명이 존재하면 최소 하나는 포함한다.
    if (allowedSentences.length > 1 && selected.length < 2) {
      return null;
    }

    // 중복 문장을 허용하지 않는다.
    if (new Set(selected).size !== selected.length) {
      return null;
    }

    return selected.join(' ');
  } catch {
    return null;
  }
}

// D-10: Claude에는 코드로 확정된 비교 결과만 전달한다.
// 숫자 계산 및 추천 사이즈 결정은 compare.ts에서 수행한다.
export async function explainSizeComparison(
  result: SizeComparisonResult,
  fetcher: typeof fetch = fetch,
): Promise<SizeExplanation> {
  const allowedSentences = buildExplanationSentences(result);

  const fallback: SizeExplanation = {
    explanation: allowedSentences.join(' '),
    source: 'fallback',
  };

  const apiKey = process.env.ANTHROPIC_API_KEY;

  // API 키가 없거나 추천할 수 없는 경우 기본 설명 반환
  if (!apiKey || result.recommendedSize === null || allowedSentences.length < 2) {
    return fallback;
  }

  try {
    const response = await fetcher(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2026-10-21',
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
        max_tokens: 512,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: JSON.stringify({
              sentences: allowedSentences,
            }),
          },
        ],
      }),
    });

    // HTTP 요청 실패
    if (!response.ok) {
      return fallback;
    }

    const data = await response.json();

    // 잘못된 응답 형식
    if (!Array.isArray(data?.content)) {
      return fallback;
    }

    const explanation = data.content
      .filter(
        (
          block: {
            type?: string;
            text?: unknown;
          } | null,
        ) => block?.type === 'text' && typeof block.text === 'string',
      )
      .map((block: { text: string }) => block.text)
      .join(' ')
      .trim();

    // 계산 결과와 Claude 응답의 일치 여부 검증
    const validated = validateExplanation(explanation, allowedSentences);

    // 검증 실패 시 정확한 기본 설명 반환
    if (!validated) {
      return fallback;
    }

    return {
      explanation: validated,
      source: 'claude',
    };
  } catch {
    // 네트워크 오류, 시간 초과, JSON 파싱 오류 등
    return fallback;
  }
}
