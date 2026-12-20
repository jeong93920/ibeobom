# 배포하기 (Vercel)

웹사이트(`web/`)를 인터넷 주소로 여는 방법입니다. HTTPS 주소가 있어야 휴대폰에서 공유하기로 담기(#26)를 쓸 수 있습니다.

## 1. Vercel에 올리기 (저장소 주인: JInsoo)

저장소를 Vercel에 연결하려면 저장소 주인의 GitHub 권한이 필요합니다. 저장소가 공개라서 무료(Hobby) 요금제로도 팀원 커밋이 모두 배포됩니다.

1. https://vercel.com 에 GitHub 계정으로 로그인
2. Add New → Project → `ibeobom` 고르기
3. **Root Directory를 `web`으로** 바꾸기. Framework는 Next.js로 자동 선택됩니다. 빌드·설치 명령은 그대로 둡니다.
4. Environment Variables에 아래 3개 넣기. 값은 각자 쓰는 `web/.env.local`과 같습니다.

| 이름 | 설명 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 없으면 빌드가 실패합니다 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 없으면 빌드가 실패합니다 |
| `SUPABASE_SERVICE_ROLE_KEY` | 모든 데이터를 볼 수 있는 키입니다. **Production에만** 넣고 채팅이나 문서에 붙여넣지 않습니다 |

   AI 피팅과 사이즈 설명까지 켜려면 아래도 넣습니다. 없어도 나머지 기능은 그대로 됩니다.

| 이름 | 설명 |
|---|---|
| `GEMINI_API_KEY` | AI 피팅용 Google AI Studio 키. 가장 간단한 방법입니다 |
| `GCP_PROJECT`, `GCP_PROJECT_NUMBER`, `GCP_SA_EMAIL` | 키 대신 구글 클라우드(Vertex AI)로 AI 피팅을 부를 때. Vercel OIDC로 로그인해서 키 파일이 필요 없습니다. 지금 배포된 사이트가 이 방법입니다 |
| `ANTHROPIC_API_KEY` | 사이즈 설명을 AI 문장으로 만들 때. 없으면 정해 둔 문장으로 설명합니다 |

5. Deploy를 누르고, 나온 주소를 단톡에 공유합니다.

그 뒤로는 main에 머지될 때마다 자동으로 다시 배포됩니다. 사이즈 설명 AI(#16)가 들어오면 `ANTHROPIC_API_KEY`도 추가합니다.

## 2. 로그인 주소 등록 (Supabase 관리자: jwa)

이걸 하지 않으면 배포한 사이트에서 로그인한 뒤 엉뚱한 주소로 돌아갑니다.

1. Supabase → Authentication → URL Configuration
2. Redirect URLs에 `https://배포주소/auth/callback` 추가. `http://localhost:3000/auth/callback`은 **지우지 않습니다.**
3. Site URL을 `https://배포주소`로 바꾸기
4. Google Cloud의 OAuth 동의 화면이 "테스트" 상태면 등록한 사람만 로그인할 수 있습니다. 팀원 밖의 사람(발표 때 친구, 채점자)도 쓰게 하려면 "프로덕션"으로 게시합니다.

## 3. 확장 프로그램 주소 바꾸기 (hyeeun)

확장 프로그램은 배포 주소 `https://ibeobom.vercel.app`으로 담습니다. 주소를 바꿀 때는 두 곳을 같이 바꾸고 `npm run build`를 다시 합니다. 둘이 어긋나면 `npm test`가 실패합니다.

- `extension/src/config.ts`의 `SERVER_URL`
- `extension/manifest.json`의 `host_permissions` (빠지면 로그인 쿠키가 가지 않습니다)

내 컴퓨터에서 켠 서버(`http://localhost:3000`)로 시험할 때는 `SERVER_URL`만 `http://localhost:3000`으로 바꿔 빌드합니다. `host_permissions`에는 두 주소가 다 들어 있습니다. 시험이 끝나면 커밋하지 말고 되돌립니다.

## 4. 배포한 뒤 확인

- [ ] 휴대폰에서 주소가 열리고 Google 로그인이 됨
- [ ] 로그인한 뒤 배포 주소로 돌아옴 (localhost로 가지 않음)
- [ ] 장바구니가 보임
- [ ] `/add`에서 29CM 링크로 담기. 서버가 29CM 페이지를 읽는 기능이라, 내 컴퓨터에서는 되고 배포한 서버에서는 막힐 수 있습니다
- [ ] 키·체형 저장
- [ ] 확장 프로그램으로 담기

## 알아 둘 것

- 서버는 서울(`icn1`)에서 돌게 했습니다(`web/vercel.json`). 기본값은 미국이라 느리고, 한국 쇼핑몰이 해외 접속을 다르게 처리할 수 있습니다.
- 무료 요금제는 하루에 100번까지만 배포됩니다. PR마다 미리보기를 배포하다가 12/20 밤에 횟수를 다 써서, main에 머지될 때만 배포하게 했습니다(`web/vercel.json`의 `git.deploymentEnabled`).
- Vercel은 요청 하나를 4.5MB까지 받습니다. 사진을 올리는 기능은 브라우저에서 먼저 줄여서 보내야 합니다.
- 12/21 0시부터는 기능 코드를 커밋할 수 없으니, 확장 프로그램 주소는 **12/20까지** 바꿔야 합니다.
