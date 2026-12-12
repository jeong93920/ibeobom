# AI 마네킹 사진을 SMPL 몸에 입히기 위한 데이터 (로컬 전용)
# anny/fit-smpl 의 사진은 SMPL 기본 몸(여 160/75, 남 175/95) 윤곽에 맞춰 둔 것이다.
# 그 몸의 정점이 사진의 어디에 찍히는지(UV)를 한 번 구해 두면, 몸이 바뀌어도 정점이 자기 자리의 사진 색을 들고 간다.
# 출력: web/{sex}-uv.bin (정점마다 u, v), web/{sex}-photo.png (몸 바깥으로 색을 번지게 한 사진)
import os, sys, numpy as np, torch
from PIL import Image
import smpl_sil as S

HERE = os.path.dirname(os.path.abspath(__file__))
FIT = os.path.join(HERE, '..', 'anny', 'fit-smpl')
OUT = os.path.join(HERE, 'web')
# 성별마다 마른 사진(a)과 통통한 사진(b). 화면에서는 지금 몸의 BMI로 둘을 섞는다
BASE = [('f', 'a', 'f160-55', 160, 55), ('f', 'b', 'f160-75', 160, 75), ('m', 'a', 'm175-70', 175, 70), ('m', 'b', 'm175-95', 175, 95)]
Wd, Hd, PX = 768, 1344, 1344 / 2.0  # smpl_sil.render 과 같은 화면 (1344px = 2m, 발바닥 y=1290)

def is_fig(a):  # 살구색 마네킹 (ai-fit.mjs 와 같은 기준)
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    return (r - b > 14) & ~((r > 245) & (g > 245) & (b > 245))

def bleed(img, fig):
    # 몸 바깥 배경을 근처 몸 색으로 부드럽게 채운다 (SMPL 몸이 사진 몸보다 조금 큰 곳, 손가락 끝 같은 데에 배경색이나 줄무늬가 묻지 않게).
    # 가까운 곳은 좁게, 먼 곳은 넓게 흐린 몸 색을 쓴다 (몸 픽셀만 평균하는 흐림)
    from PIL import ImageFilter
    # 사진 가장자리 2px는 배경과 섞인 밝은 색이라 버리고 안쪽 색만 쓴다
    fig = np.array(Image.fromarray((fig * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 127
    out = img.astype(np.float32).copy(); have = fig.copy()
    w8 = Image.fromarray((fig * 255).astype(np.uint8))
    for r in [3, 8, 20, 50, 120]:
        wb = np.array(w8.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
        cb = np.stack([np.array(Image.fromarray((img[..., k] * fig).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) for k in range(3)], -1)
        ok = ~have & (wb > 0.08)
        out[ok] = cb[ok] / wb[ok][:, None]; have |= ok
    return out.clip(0, 255).astype(np.uint8)

meta = {}
for sex, ab, name, cm, kg in BASE:
    M = S.load(sex); beta, h, m = S.fit(M, cm, kg)
    v = S.forward(M, beta, S.pose_mannequin(), hs=M['hs']).detach().numpy()
    sx = Wd / 2 + (v[:, 0] - v[:, 0].mean()) * PX; sy = 1290 - (v[:, 1] - v[:, 1].min()) * PX
    uv = np.stack([sx / Wd, 1 - sy / Hd], 1).astype(np.float32)
    uv.tofile(os.path.join(OUT, f'{sex}-{ab}-uv.bin'))
    # 지금 코드로 그린 윤곽이 사진을 맞출 때 쓴 윤곽과 같은지 확인
    old = np.array(Image.open(os.path.join(FIT, f'{name}-mask.png')).convert('RGB'))
    old_m = (old[..., 1] > 200) & (old[..., 0] < 60)
    from PIL import ImageDraw
    cur = Image.new('L', (Wd, Hd), 0); d = ImageDraw.Draw(cur); f = M['f'].numpy()
    for t in f: d.polygon([(sx[j], sy[j]) for j in t], fill=255)
    cur_m = np.array(cur) > 127
    iou = (old_m & cur_m).sum() / (old_m | cur_m).sum()
    photo = np.array(Image.open(os.path.join(FIT, f'{name}-fit.png')).convert('RGB'))
    fig = is_fig(photo)
    bg = np.median(photo[~fig & (np.arange(Hd)[:, None] < 200)], 0)
    Image.fromarray(bleed(photo, fig)).save(os.path.join(OUT, f'{sex}-{ab}-photo.png'))
    meta.setdefault(sex, {})[ab] = {'bmi': round(kg / (cm / 100) ** 2, 2), 'bg': bg.astype(int).tolist()}
    print(f'{sex}-{ab} {name}: 윤곽 일치 {iou * 100:.1f}% (사진 맞출 때 윤곽 대비), 사진 몸 {fig.mean() * 100:.1f}%, 배경색 {bg.astype(int).tolist()}')

import json
json.dump(meta, open(os.path.join(OUT, 'photo.json'), 'w'))
print(meta)
