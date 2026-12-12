// 입어봄 로고 만들기: 글꼴 없이 선과 원으로 직접 그린 글자 + 파란 점
// 글꼴을 쓰지 않아서 어느 컴퓨터에서나 똑같이 보이고 글꼴 라이선스 걱정이 없다.
// 실행: node scripts/make-logo.mjs  (저장소 루트에서)
import { writeFileSync } from 'node:fs';
const OUT = 'web/public/brand/', APP = 'web/src/app/';
const BLUE = '#0078FF', SW = 9;
// 한 글자 칸은 60x64. 선 두께 SW, 끝은 평평하게
const syl = {
  ip: `<circle cx="19" cy="17" r="12.5"/><path d="M51 0 V35"/><path d="M10 40 V64 H51 V40 M10 52 H51"/>`,
  eo: `<circle cx="20" cy="32" r="15.5"/><path d="M53 0 V64 M37 32 H53"/>`,
  bom: `<path d="M12 0 V21 H48 V0 M12 10.5 H48"/><path d="M30 21 V33 M2 33 H58"/><path d="M12 42 H48 V64 H12 Z"/>`,
};
const word = (fg) => `<g fill="none" stroke="${fg}" stroke-width="${SW}" stroke-linejoin="miter" stroke-linecap="butt">
  <g transform="translate(4.5 4.5)">${syl.ip}</g><g transform="translate(70.5 4.5)">${syl.eo}</g><g transform="translate(136.5 4.5)">${syl.bom}</g></g>`;
const dot = `<circle cx="212" cy="64" r="7.5" fill="${BLUE}"/>`;
const svg = (vb, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${extra}>${body}</svg>\n`;
writeFileSync(OUT + 'logo.svg', svg('0 0 222 73', word('#111111') + dot, 'role="img" aria-label="입어봄"'));
writeFileSync(OUT + 'logo-white.svg', svg('0 0 222 73', word('#FFFFFF') + dot, 'role="img" aria-label="입어봄"'));
// 아이콘: 검은 정사각형에 "입" + 파란 점. 브라우저 탭 아이콘(app/icon.svg)과 홈 화면용 사각 버전
const icon = (rx) => svg('0 0 100 100', `<rect width="100" height="100" rx="${rx}" fill="#000"/><g transform="translate(13 18)" fill="none" stroke="#fff" stroke-width="${SW}">${syl.ip}</g><circle cx="83" cy="79" r="6.5" fill="${BLUE}"/>`, 'role="img" aria-label="입어봄"');
writeFileSync(APP + 'icon.svg', icon(22));
writeFileSync(OUT + 'icon-square.svg', icon(0)); // apple-icon.png는 이 파일을 180px로 바꿔서 만든다
console.log('ok');
