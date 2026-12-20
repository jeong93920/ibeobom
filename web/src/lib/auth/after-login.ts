// 로그인한 뒤 원래 보던 화면으로 돌아가기 (#26)
//
// Supabase에 등록한 돌아올 주소는 /auth/callback 하나라서, 주소 뒤에 값을 붙이면 거절될 수 있다.
// 그래서 돌아갈 화면은 10분짜리 쿠키에 잠깐 적어 두고 /auth/callback에서 읽는다.
import { safeBack } from '../../../../shared/safe-back.ts';

export const AFTER_LOGIN_COOKIE = 'after_login';

/** 로그인 버튼을 누를 때 적을 쿠키. 돌아갈 화면이 없으면 예전 값을 지운다 */
export function afterLoginCookie(next: string | null, https: boolean): string {
  const path = safeBack(next ?? undefined);
  const value = encodeURIComponent(path);
  // 쿠키 하나는 4KB까지라 너무 긴 주소는 적지 않는다
  const keep = path !== '/' && value.length < 3000;
  return [
    `${AFTER_LOGIN_COOKIE}=${keep ? value : ''}`,
    'Path=/',
    `Max-Age=${keep ? 600 : 0}`,
    'SameSite=Lax',
    ...(https ? ['Secure'] : []),
  ].join('; ');
}

/** 쿠키 값에서 돌아갈 주소. 우리 사이트 안의 주소가 아니면 첫 화면 */
export function afterLoginPath(cookieValue: string | undefined): string {
  return safeBack(cookieValue);
}
