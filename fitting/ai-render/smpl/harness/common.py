# 하네스 공용: 경로, 그림 읽기/쓰기, 마스크 그리기 (로컬 전용)
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
RUNS = os.path.join(HERE, 'runs')
W, H = 768, 1344

def load_rgb(p):
    return np.asarray(Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS), dtype=np.float32)

def save_rgb(a, p):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(p)

def save_gray(a, p):
    Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).save(p)

def poly_mask(polys, ss=4):
    """윤곽 다각형들을 4배 크기로 칠한 뒤 줄여 0~1 마스크로 (가장자리 계단 없이)"""
    big = Image.new('L', (W * ss, H * ss), 0); d = ImageDraw.Draw(big)
    for p in polys: d.polygon([(x * ss, y * ss) for x, y in p['pts']], fill=255)
    return np.asarray(big.resize((W, H), Image.LANCZOS), dtype=np.float32) / 255

def grow(m, px):
    """마스크를 px만큼 키우기(+) / 줄이기(-). 3x3 최대/최소를 px번 (큰 필터보다 빠르다)"""
    b = m > 0.5; f = np.logical_or if px > 0 else np.logical_and
    for _ in range(abs(int(round(px)))):
        c = b.copy()
        c[1:] = f(c[1:], b[:-1]); c[:-1] = f(c[:-1], b[1:]); c[:, 1:] = f(c[:, 1:], b[:, :-1]); c[:, :-1] = f(c[:, :-1], b[:, 1:])
        b = c
    return b.astype(np.float32)

def blur(m, r):
    return np.asarray(Image.fromarray(np.clip(m * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255

def body_mask(rgb):
    """AI 마네킹 그림에서 몸(살색) 부분 0~1. 배경은 거의 무채색 회색, 살색은 R이 B보다 확실히 크다"""
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    a = np.clip((R - B - 22) / 14, 0, 1) * (R > 60)   # 발 옆 바닥 그림자(R-B 약 20)는 빼고 살색(R-B 35 이상)만
    # 여자 마네킹은 밝은 곳(정수리, 어깨 하이라이트)이 기준에 못 미쳐 구멍이 났다 → 바깥과 이어지지 않은 구멍은 몸으로 채운다
    im = Image.fromarray(((a > 0.5) * 255).astype(np.uint8)).copy(); ImageDraw.floodfill(im, (0, 0), 128)
    return np.maximum(a, (np.asarray(im) != 128).astype(np.float32))

def jdump(o, p):
    with open(p, 'w') as f: json.dump(o, f, ensure_ascii=False, indent=1)

def jload(p):
    with open(p) as f: return json.load(f)
