# 렌더 입력(v5): 옷 윤곽 안을 옷 색으로 미리 칠한 초록 마네킹 그림을 만든다.
# 선·마스크로 높이를 알려 주면 AI가 무시하고 상품 사진 속 높이(사진 모델 기준)로 그렸다. 이미 칠해진 큰 덩어리는 위치를 잘 지킨다.
# 쓰기: python fill.py <run 폴더> <r,g,b>
# 만드는 것: in-fill.png (768x1344), in-fill-pad.png (768x1376, pro 모델은 이 크기로 돌려줘서 아래를 늘려 맞춘다)
# 출력(JSON): 지시문에 넣을 높이 설명 (배꼽·무릎 기준 cm)
import sys, os, json
import numpy as np
from PIL import Image
from common import *

run, col = sys.argv[1], np.array([float(v) for v in sys.argv[2].split(',')], np.float32)
job = jload(os.path.join(run, 'job.json')); rows = jload(os.path.join(run, 'in-rows.json')); ppc = job['pxPerCm']; cm = job['cm']
gin = load_rgb(os.path.join(run, 'in-green.png'))
fit = blur(np.asarray(Image.open(os.path.join(run, 'in-fit.png')), np.float32) / 255, 0.8 * ppc)
body = np.asarray(Image.open(os.path.join(run, 'body.png')), np.float32) / 255
# 음영: 몸 위는 초록 마네킹의 밝기를 조금 살리고(입체감), 몸 밖은 평평하게
lum = gin @ np.array([0.299, 0.587, 0.114], np.float32); ref = np.median(lum[body > 0.9])
# 음영을 세게 넣으면 몸 밖 부분이 투명해 보여서 살짝만 넣는다
FLAT = os.environ.get('FILL_FLAT') == '1'   # 상의: 몸 음영을 넣으면 AI가 가슴·배 굴곡까지 따라 그려 옷이 달라붙었다
sh = np.ones_like(lum) if FLAT else np.clip(lum / ref, 0.6, 1.2) ** 0.2; fin = (body > 0.5) & (fit > 0.5)
shade = np.where(body > 0.5, sh, np.percentile(sh[fin], 20) if fin.any() else 1.0)[..., None]   # 몸 밖은 몸 위 평균 밝기로
# 배경도 마네킹과 같은 초록으로 칠한다. 흰 옷이 연회색 배경 위에 그려지면 색 차이가 작아 누끼가 들쭉날쭉했다.
# 배경이 초록이면 초록이 아닌 곳이 곧 옷이라 옷 색과 상관없이 딴다. FILL_BG_GREEN=0이면 예전처럼 회색 배경
BG_GREEN = os.environ.get('FILL_BG_GREEN', '1') == '1'
if BG_GREEN:
    green = np.median(gin[body > 0.9], 0)
    gin = gin * body[..., None] + green * (1 - body[..., None])
jdump({'bgGreen': BG_GREEN}, os.path.join(run, 'in-fill.json'))
a = np.clip((fit - 0.4) / 0.2, 0, 1)[..., None]   # 가장자리 2~3픽셀만 부드럽게
img = gin * (1 - a) + np.clip(col * shade, 0, 255) * a
save_rgb(img, os.path.join(run, 'in-fill.png'))
pad = np.concatenate([img, np.repeat(img[-1:], 1376 - img.shape[0], 0)], 0)
save_rgb(pad, os.path.join(run, 'in-fill-pad.png'))

# 높이 설명: 서 있는 사람의 배꼽은 키의 약 60%, 무릎 가운데는 약 28.5% 높이
H = lambda r: (1290 - r) / ppc
out = {}
if 'waist' in rows:
    d = cm * 0.60 - H(rows['waist'])
    out['waist'] = f'the top edge of the waistband sits about {abs(d):.0f} cm {"below" if d >= 0 else "above"} the navel'
h, k = H(rows['hem']), cm * 0.285
if 'waist' not in rows:   # 상의: 밑단을 가랑이(키의 약 47%) 기준으로 말한다
    d = h - cm * 0.47
    out['hem'] = f'the bottom hem ends about {abs(d):.0f} cm {"above" if d >= 0 else "below"} the crotch' if abs(d) >= 2 else 'the bottom hem ends at the crotch'
elif h < 3: out['hem'] = 'the hems reach the floor, covering the top of the feet'
elif h < 15: out['hem'] = f'the hems end at the ankles, about {h:.0f} cm above the floor'
elif abs(h - k) < 2: out['hem'] = 'the hems end at the middle of the knee'
else: out['hem'] = f'the hems end about {abs(h - k):.0f} cm {"above" if h > k else "below"} the middle of the knee'
print(json.dumps(out))
