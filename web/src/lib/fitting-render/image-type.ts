// 상품 사진의 종류를 파일 첫 부분으로 알아낸다.
// 쇼핑몰 이미지 서버가 JPG를 application/x-www-form-urlencoded로 보내는 일이 있어서 content-type만 믿지 않는다.
export function imageType(buf: Uint8Array, contentType: string | null): string | null {
  const text = (from: number, to: number) => String.fromCharCode(...buf.subarray(from, to));
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && text(1, 4) === 'PNG') return 'image/png';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  const mime = contentType?.split(';')[0].trim().toLowerCase() ?? '';
  return mime.startsWith('image/') ? mime : null;
}
