# 1단계: 렌더 입력 만들기 (Gemini는 부르지 않는다)
# 쓰기: python prep.py <outline.json> <mannequin.png> <run-id> <기준 사이즈>
# 만드는 것: runs/<id>/in-green.png (초록 마네킹), in-mask.png (기준 사이즈 옷 자리), review.png (검수용), job.json
import sys, os, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from common import *

outline_p, man_p, rid, base = sys.argv[1:5]; HOOD = 'hood' in sys.argv[5:]   # hood: 후드 자리(목 뒤 고리)도 옷 자리에 넣는다
run = os.path.join(RUNS, rid); os.makedirs(run, exist_ok=True)
O = jload(outline_p)
man = load_rgb(man_p)
save_rgb(man, os.path.join(run, 'mannequin.png'))
shutil.copy(outline_p, os.path.join(run, 'outline.json'))

# 초록 마네킹: 몸 픽셀의 밝기(음영)는 그대로 두고 색만 크로마 초록으로. 옷과 몸을 나중에 색으로 깔끔하게 가르기 위해서
a = body_mask(man); a = np.maximum(a, grow(grow(a, 3), -3))[..., None]   # 겨드랑이 어두운 주름도 몸으로 (빠지면 붉은 테두리가 남았다)
lum = man @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
ref = np.median(lum[a[..., 0] > 0.9])
GREEN = np.array([70, 200, 60], dtype=np.float32)
green = np.clip(GREEN * (lum / ref)[..., None] ** 0.9, 0, 255)
gman = man * (1 - a) + green * a
save_rgb(gman, os.path.join(run, 'in-green.png'))
save_gray(a[..., 0], os.path.join(run, 'body.png'))

m = poly_mask(O['sizes'][base]['polys'])
if HOOD:
    # 내려 놓은 후드: 정면에서 보면 목 뒤로 두툼한 고리. 두 옆목점 바깥 3cm, 옆목점 위 7cm까지의 타원 중 머리·목(몸)이 아닌 곳
    bp = O['sizes'][base]['polys'][0]; A = bp['anchors']; P = np.array(bp['pts'])
    hr, hl = P[A[0]], P[A[7]]; ppc = O['pxPerCm']; cx = (hr[0] + hl[0]) / 2; cy = (hr[1] + hl[1]) / 2
    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]
    rx = abs(hr[0] - hl[0]) / 2 + 3 * ppc; ry = 7 * ppc
    ell = (((xx - cx) / rx) ** 2 + ((yy - (cy + 1 * ppc)) / ry) ** 2 <= 1) & (yy <= cy + 2 * ppc)
    extra = (ell & (a[..., 0] < 0.5)).astype(np.float32)
    save_gray(extra, os.path.join(run, 'in-extra.png')); m = np.maximum(m, extra)
if O['sizes'][base]['polys'][0]['kind'] == 'pants':
    # 가랑이 아래 두 다리 사이: 보이는 마네킹 그림은 허벅지 안쪽이 붙어 있는데 3D 몸으로 만든 윤곽은 틈이 있어 살이 보였다.
    # 가랑이부터 한 줄씩 내려가며, 두 바짓가랑이 사이 틈이 전부 몸이면 바지로 메운다. 틈에 배경이 보이는 줄에서 멈춘다
    pp = O['sizes'][base]['polys'][0]; P = np.array(pp['pts']); xc, yc = P[pp['anchors'][5]]
    body = a[..., 0] > 0.5; mb = m > 0.5; extra = np.zeros_like(m)
    for r in range(int(np.ceil(yc)), m.shape[0]):
        c = int(round(xc)); row = mb[r]
        if row[c]: continue
        l = c; rr = c
        while l > 0 and not row[l - 1]: l -= 1
        while rr < m.shape[1] - 1 and not row[rr + 1]: rr += 1
        if rr - l > 8 * O['pxPerCm']: break
        if body[r, l:rr + 1].mean() >= 0.9: extra[r, l:rr + 1] = 1; continue
        # 허벅지가 떨어지기 시작하는 줄: 양쪽 가장자리에 붙은 몸 픽셀만 메우고, 더 없으면 멈춘다
        k1 = l; k2 = rr
        while k1 <= rr and body[r, k1]: k1 += 1
        while k2 >= l and body[r, k2]: k2 -= 1
        if k1 == l and k2 == rr: break
        extra[r, l:k1] = 1; extra[r, k2 + 1:rr + 1] = 1
    print('다리 사이 메움', int(extra.sum()), 'px')
    save_gray(extra, os.path.join(run, 'in-extra.png')); m = np.maximum(m, extra)
    m[(grow(extra, 1.5) > 0.5) & (m > 0.2)] = 1.0   # 메운 곳과 윤곽 사이 흐린 경계선 지우기
save_gray(m, os.path.join(run, 'in-mask.png'))

jdump({'id': rid, 'kind': O['sizes'][base]['polys'][0]['kind'], 'base': base, 'cm': O['cm'], 'pxPerCm': O['pxPerCm'], 'sizes': list(O['sizes'].keys())}, os.path.join(run, 'job.json'))

# 검수용 한 장
F = ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc', 22)
ov = gman.copy(); ov[m > 0.5] = ov[m > 0.5] * 0.5 + np.array([255, 0, 255]) * 0.5
z = Image.new('RGB', (3 * 400, 720), 'white'); d = ImageDraw.Draw(z)
for i, (im, t) in enumerate([(gman, '① 초록 마네킹 (보냄)'), (np.repeat(m[..., None] * 255, 3, 2), f'② 옷 자리 {base} (보냄)'), (ov, '참고: 겹친 모습 (안 보냄)')]):
    z.paste(Image.fromarray(im.astype(np.uint8)).resize((380, 665)), (i * 400, 48)); d.text((i * 400 + 4, 10), t, fill='black', font=F)
z.save(os.path.join(run, 'review.png'))
print(run)
