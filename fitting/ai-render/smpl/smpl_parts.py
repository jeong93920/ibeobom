# 세부 체형 슬라이더: 한 부위 치수만 바꾸고 키와 다른 부위 치수는 그대로 두는 몸 변화 방향을 만든다
# 체형값(SMPL 앞쪽 100개)으로 각 치수가 얼마나 변하는지 재서(1차 근사), "이 치수만 1cm, 나머지는 0"을 만족하는
# 가장 작은 체형값 변화를 푼다. 체형값이 작게 변할수록 실제 사람에게 흔한 변화다.
# python smpl_parts.py → web/{m,f}-parts.bin, web/parts.json (로컬 전용, git에 올리지 않는다)
import os, json, numpy as np, torch, smpl_sil as S

NX = 100
OUT = os.path.join(S.HERE, 'web')
TORSO = {0, 3, 6, 9, 12, 13, 14}

def hull_len(p):  # 2D 점들을 줄자로 감은 둘레 (볼록 껍질 둘레)
    p = np.unique(p.round(5), axis=0)
    if len(p) < 3: return 0.0
    p = p[np.lexsort((p[:, 1], p[:, 0]))]
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for q in p:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], q) <= 0: lo.pop()
        lo.append(q)
    for q in p[::-1]:
        while len(up) >= 2 and cross(up[-2], up[-1], q) <= 0: up.pop()
        up.append(q)
    h = np.array(lo[:-1] + up[:-1]); return float(np.linalg.norm(h - np.roll(h, -1, 0), axis=1).sum())

def measures(M, v):  # 차렷이 아닌 기본 T자 몸에서 잰다 (팔이 옆으로 뻗어 있어 몸통 단면이 깨끗하다)
    v = v.numpy(); J = M['J'].numpy() @ v; dom = M['dom']
    sl = lambda y, keep, w=0.012: v[(np.abs(v[:, 1] - y) < w) & keep]
    torso = np.isin(dom, list(TORSO)); hipset = np.isin(dom, [0, 1, 2])
    circ = lambda pts: hull_len(pts[:, [0, 2]]) * 100
    bot = v[:, 1].min(); H = v[:, 1].max() - bot
    crotch = v[M['crotch'].numpy(), 1].min() - bot
    arm = v[(dom == 16) & (np.abs(v[:, 0] - (J[16, 0] + 0.4 * (J[18, 0] - J[16, 0]))) < 0.012)]
    a, b, c = v[M['f'][:, 0]], v[M['f'][:, 1]], v[M['f'][:, 2]]
    return {
        'height': H * 100,
        'shoulder': abs(J[16, 0] - J[17, 0]) * 100,
        'chest': circ(sl(J[9, 1] - 0.05, torso)),
        'waist': circ(sl(J[3, 1] + 0.6 * (J[6, 1] - J[3, 1]), torso)),
        'belly': circ(sl(J[3, 1] - 0.02, torso)),
        'hip': circ(sl(J[1, 1] - 0.04, hipset)),
        'thigh': circ(sl(J[1, 1] - 0.14, dom == 1)),
        'arm': hull_len(arm[:, [1, 2]]) * 100,
        'leg': crotch * 100,
        'kg': abs((a * np.cross(b, c)).sum() / 6) * S.DENSITY,
    }

SLIDERS = [  # 이름, 화면 이름, 1단계 크기(cm), 같이 바뀌어도 되는 치수
    ('shoulder', '어깨너비', 1, []), ('chest', '가슴둘레', 2, []), ('waist', '허리둘레', 2, ['belly']), ('belly', '배', 2, ['waist']),
    ('hip', '엉덩이둘레', 2, []), ('thigh', '허벅지 굵기', 1.5, []), ('arm', '팔 굵기', 1, []), ('leg', '다리 길이', 1.5, []),
]
KEYS = ['height', 'shoulder', 'chest', 'waist', 'belly', 'hip', 'thigh', 'arm', 'leg']

meta = {'sliders': []}
for sex in ['m', 'f']:
    M = S.load(sex, NX); M['dom'] = M['W'].numpy().argmax(1); S.ratios(M, M['v'])
    z = torch.zeros(NX, dtype=torch.float64)
    m0 = measures(M, S.forward(M, z))
    Jm = np.zeros((len(KEYS) + 1, NX))  # 체형값 하나를 1 바꿨을 때 각 치수 변화 (마지막 줄은 몸무게)
    for k in range(NX):
        e = torch.zeros(NX, dtype=torch.float64); e[k] = 1.0
        mp, mn = measures(M, S.forward(M, e)), measures(M, S.forward(M, -e))
        Jm[:, k] = [(mp[q] - mn[q]) / 2 for q in KEYS + ['kg']]
    print(sex, '평균 몸', {q: round(m0[q], 1) for q in KEYS + ['kg']})
    pose = S.pose_mannequin(); P0 = S.forward(M, z, pose)
    dirs = []
    for name, label, step, free in SLIDERS:
        rows = [i for i, q in enumerate(KEYS) if q not in free]
        A = Jm[rows]; t = np.array([step if KEYS[i] == name else 0.0 for i in rows])
        d = A.T @ np.linalg.solve(A @ A.T + 1e-6 * np.eye(len(rows)), t)  # 조건을 만족하는 가장 작은 변화
        got = Jm @ d
        print(f'  {label} +{step}cm: 체형값 크기 {np.linalg.norm(d):.2f}, ' + ', '.join(f'{q} {g:+.2f}' for q, g in zip(KEYS + ['kg'], got) if abs(g) > 0.05))
        with torch.no_grad(): dirs.append((S.forward(M, torch.tensor(d), pose) - P0).numpy())
        if sex == 'm': meta['sliders'].append({'key': name, 'label': label, 'step': step})
        meta['sliders'][[s['key'] for s in meta['sliders']].index(name)][f'kg_{sex}'] = round(float(got[-1]), 3)
    np.stack(dirs).astype(np.float32).tofile(os.path.join(OUT, f'{sex}-parts.bin'))
json.dump(meta, open(os.path.join(OUT, 'parts.json'), 'w'), ensure_ascii=False)
print('ok')
