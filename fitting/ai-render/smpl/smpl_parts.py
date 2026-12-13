# 세부 체형 슬라이더 데이터 (로컬 전용, git에 올리지 않는다)
# 1) 어깨·가슴·허리·배·엉덩이·팔·다리 길이: 한 치수만 바꾸고 키와 다른 치수는 그대로 두는 체형값 변화를 푼다 (SMPL 체형값이라 몸이 자연스럽다)
# 2) 다리 굵기·허리둘레: 화면에서 그 부위만 직접 바꾼다 (다리는 체형값으로 많이 못 늘리고, 허리는 체형값으로 하면 배가 같이 움직여서).
#    그때 쓸 부위 가중치와 치수 기준 정점
# python smpl_parts.py → web/{m,f}-parts.bin, web/{m,f}-regions.bin, web/parts.json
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
    yb = J[9, 1] + M['bust_dy']; hp = sl(J[1, 1] - 0.04, hipset)
    return {
        'height': H * 100,
        'shoulder': abs(J[16, 0] - J[17, 0]) * 100,
        'chest': circ(sl(J[9, 1] - 0.05, torso)),
        'waist': circ(sl(J[3, 1] + 0.6 * (J[6, 1] - J[3, 1]), torso)),
        'belly': circ(sl(J[3, 1] - 0.02, torso)),
        'hip': circ(hp),
        'thigh': circ(sl(J[1, 1] - 0.14, dom == 1)),
        # 다리는 한 곳만 묶으면 위아래가 몰래 변해서 (팔을 줄이면 종아리가 줄던 문제) 여러 높이를 같이 잰다
        'thigh2': circ(sl(J[1, 1] + 0.65 * (J[4, 1] - J[1, 1]), dom == 1)),
        'knee': circ(sl(J[4, 1], np.isin(dom, [1, 4]))),
        'calf': circ(sl(J[4, 1] + 0.3 * (J[7, 1] - J[4, 1]), dom == 4)),
        'ankle': circ(sl(J[4, 1] + 0.8 * (J[7, 1] - J[4, 1]), dom == 4)),
        'arm': hull_len(arm[:, [1, 2]]) * 100,
        'leg': crotch * 100,
        'kg': abs((a * np.cross(b, c)).sum() / 6) * S.DENSITY,
        # 여자용: 가슴(젖꼭지 높이) 둘레, 밑가슴 둘레, 골반 너비, 엉덩이가 뒤로 나온 정도
        'bust': circ(sl(yb, torso, 0.01)),
        'underbust': circ(sl(yb - 0.085, torso, 0.01)),
        'hipw': (hp[:, 0].max() - hp[:, 0].min()) * 100,
        'butt': (J[0, 2] - hp[:, 2].min()) * 100,
    }

# 성별마다 슬라이더: 이름, 화면 이름, 1단계 크기(cm), 같이 바뀌어도 되는 치수
# 허리둘레와 다리 굵기는 화면에서 직접 바꾸므로 여기 없다 (남자 'waist'·'thigh'는 예전 호환용으로 남겨 둠)
SLIDERS = {
    'm': [('shoulder', '어깨너비', 1, []), ('chest', '가슴둘레', 2, []), ('waist', '허리둘레', 2, ['belly']), ('belly', '배', 2, ['waist']),
          ('hip', '엉덩이둘레', 2, []), ('thigh', '허벅지 굵기', 1.5, []), ('arm', '팔 굵기', 1, []), ('leg', '다리 길이', 1.5, [])],
    # 여자 가슴둘레는 몸통 둘레(밑가슴)로 잡고 가슴(유방) 크기는 거기에 자연스럽게 따라오게 한다 (가슴 크기만 따로 조절하는 건 뺐다)
    # 허리도 자연스러운 만큼 따라오게 한다. 허리를 반만 따라오게 했더니 밑가슴과 허리 사이 옆구리가 혹처럼 튀어나왔다
    'f': [('shoulder', '어깨너비', 1, []), ('underbust', '가슴둘레', 2, ['bust', 'waist']), ('belly', '배', 2, ['waist']),
          ('hipw', '골반 너비', 1, ['hip']), ('arm', '팔뚝', 1, []), ('leg', '다리 길이', 1.5, [])],
}
LEGS = ['thigh2', 'knee', 'calf', 'ankle']
KEYS = {'m': ['height', 'shoulder', 'chest', 'waist', 'belly', 'hip', 'thigh', 'arm', 'leg'] + LEGS,
        'f': ['height', 'shoulder', 'bust', 'underbust', 'waist', 'belly', 'hip', 'hipw', 'butt', 'thigh', 'arm', 'leg'] + LEGS}
# 슬라이더 하나를 움직일 때 다른 치수가 따라오는 정도. 몸에서 위아래로 가까울수록 많이 따라온다
# (가슴을 줄이면 허리·배도 조금 줄어야 배만 나와 보이지 않는다). 거리 0.5 → 50%, 1 → 40%, 1.5 → 30%, 2 → 20%, 3 이상 → 0
POS = {'shoulder': 0, 'arm': 0.5, 'chest': 1, 'bust': 1, 'underbust': 1.5, 'waist': 2, 'belly': 2.5, 'hip': 3, 'hipw': 3, 'butt': 3, 'thigh': 3.5,
       'thigh2': 3.9, 'knee': 4.3, 'calf': 4.7, 'ankle': 5.2}
UPPER = ['shoulder', 'chest', 'underbust', 'bust', 'arm']  # 다리와 상관없는 위쪽 부위
def follow(a, b):
    if a not in POS or b not in POS: return 0.0
    return max(0.0, 0.6 - 0.2 * abs(POS[a] - POS[b]))

# 여자 기본 몸매: 키·몸무게는 그대로, 가슴은 조금 크게, 허리는 잘록하게, 골반·엉덩이는 둥글게
STYLE_F = {'height': 0, 'kg': 0, 'shoulder': -2, 'bust': 5, 'underbust': -1, 'waist': -5, 'belly': -2.5, 'hip': 3, 'hipw': 1, 'butt': 1.5, 'thigh': 0, 'arm': -0.5, 'leg': 0}

meta, bust_dy = {}, {}
for sex in ['m', 'f']:
    M = S.load(sex, NX); M['dom'] = M['W'].numpy().argmax(1); S.ratios(M, M['v'])
    v0 = M['v'].numpy(); J0 = M['J'].numpy() @ v0  # 가슴 높이: 평균 몸에서 가슴이 가장 앞으로 나온 높이 (척추3 관절 기준)
    pick = np.isin(M['dom'], [6, 9]) & (np.abs(v0[:, 0]) > 0.04) & (np.abs(v0[:, 0]) < 0.13) & (v0[:, 1] > J0[6, 1]) & (v0[:, 1] < J0[12, 1])
    M['bust_dy'] = float(v0[pick][v0[pick][:, 2].argmax(), 1] - J0[9, 1])
    keys = KEYS[sex] + ['kg']
    z = torch.zeros(NX, dtype=torch.float64)
    m0 = measures(M, S.forward(M, z))
    Jm = np.zeros((len(keys), NX))  # 체형값 하나를 1 바꿨을 때 각 치수 변화 (마지막 줄은 몸무게)
    for k in range(NX):
        e = torch.zeros(NX, dtype=torch.float64); e[k] = 1.0
        mp, mn = measures(M, S.forward(M, e)), measures(M, S.forward(M, -e))
        Jm[:, k] = [(mp[q] - mn[q]) / 2 for q in keys]
    print(sex, '평균 몸', {q: round(float(m0[q]), 1) for q in keys})
    pose = S.pose_mannequin(); P0 = S.forward(M, z, pose)
    legw = M['W'].numpy()[:, [1, 2, 4, 5, 7, 8, 10, 11]].sum(1)  # 다리 관절에 붙은 정도 (0~1)
    dirs, sl = [], []
    def least(targets):  # 조건을 만족하는 가장 작은 체형값 변화 = 실제 사람에게 가장 흔한 변화
        rows = [i for i, q in enumerate(keys) if q in targets]
        A = Jm[rows]; t = np.array([targets[keys[i]] for i in rows], dtype=float)
        return A.T @ np.linalg.solve(A @ A.T + 1e-6 * np.eye(len(rows)), t)
    def solve(targets, label):
        d = least(targets)
        got = Jm @ d
        print(f'  {label}: 체형값 크기 {np.linalg.norm(d):.2f}, ' + ', '.join(f'{q} {g:+.2f}' for q, g in zip(keys, got) if abs(g) > 0.05))
        with torch.no_grad(): dirs.append((S.forward(M, torch.tensor(d), pose) - P0).numpy())
        return got
    for name, label, step, free in SLIDERS[sex]:
        # 실제 사람에서 이 치수가 step만큼 클 때 다른 치수가 얼마나 같이 큰지 (키·다리 길이만 고정한 가장 흔한 변화)
        tn = {name: step, 'height': 0.0}
        if name != 'leg': tn['leg'] = 0.0
        nat = Jm @ least(tn)
        # 그 중 가까운 부위만 일부 따라오게: 가까울수록 많이 (follow), 멀면 그대로. 다리 길이는 아무것도 안 따라옴
        # free에 적힌 치수(허리↔배처럼 원래 같이 움직이는 것)는 자연스러운 만큼 다 따라온다. 몸무게는 결과대로
        targets = {}
        for i, q in enumerate(keys):
            if q in ('kg',) or q in free: continue
            if q == name: targets[q] = step
            elif q in ('height', 'leg') or name == 'leg': targets[q] = 0.0
            else: targets[q] = follow(name, q) * nat[i]
        got = solve(targets, f'{label} +{step}cm')
        if name in UPPER:  # 위쪽 부위 슬라이더는 다리를 전혀 안 건드리게 (골반 아래로 갈수록 0, 관절 가중치라 경계가 부드럽다)
            dirs[-1] = dirs[-1] * (1 - legw)[:, None]
        sl.append({'key': name, 'label': label, 'step': step, 'kg': round(float(got[-1]), 3)})
    # 팔 길이: 체형값으로는 팔만 길어지지 않아서 직접 만든다. 어깨 관절에서 손목 쪽으로 팔을 늘이고 손은 통째로 옮긴다
    # (팔에 붙은 정점만, 어깨에 가까울수록 덜 움직여서 어깨는 그대로). 손목이 1cm 멀어지는 변화
    with torch.no_grad(): vP = P0.numpy()
    JP = M['J'].numpy() @ vP; Wt = M['W'].numpy(); D = np.zeros_like(vP)
    for sh, wr, chain in [(16, 20, [16, 18, 20, 22]), (17, 21, [17, 19, 21, 23])]:
        d = JP[wr] - JP[sh]; L = np.linalg.norm(d); d = d / L
        t = np.clip((vP - JP[sh]) @ d, 0, L) / L
        D += (Wt[:, chain].sum(1) * t)[:, None] * d[None, :] * 0.01
    dirs.append(D); sl.append({'key': 'armlen', 'label': '팔 길이', 'step': 1, 'kg': 0})
    meta['sliders_' + sex] = sl; bust_dy[sex] = M['bust_dy']
    if sex == 'f': solve(STYLE_F, '여자 기본 몸매'); meta['style_f'] = len(dirs) - 1
    np.stack(dirs).astype(np.float32).tofile(os.path.join(OUT, f'{sex}-parts.bin'))

# --- 다리 굵기용 ---
REGIONS = ['다리 왼', '다리 오른', '팔 왼', '팔 오른', '몸통', '쇄골 왼', '쇄골 오른', '팔 전체 왼', '팔 전체 오른', '다리 전체']
meta.update({'regions': REGIONS, 'density': S.DENSITY})

for sex in ['m', 'f']:
    M = S.load(sex); S.ratios(M, M['v'])
    W = M['W'].numpy(); g = lambda js, f=None: W[:, js].sum(1) if f is None else W[:, js] @ np.array(f)
    reg = np.stack([
        g([1, 4, 7], [1, 1, .5]), g([2, 5, 8], [1, 1, .5]),        # 다리 굵기 (발은 빼고)
        g([16, 18, 20], [1, 1, .4]), g([17, 19, 21], [1, 1, .4]),  # 팔 굵기 (손은 빼고)
        g([0, 3, 6, 9]),                                           # 몸통
        W[:, 13], W[:, 14],                                        # 쇄골 (어깨 넓이)
        g([16, 18, 20, 22]), g([17, 19, 21, 23]),                  # 팔 전체 (어깨 넓이, 팔이 몸에 안 박히게 밀기)
        g([1, 2, 4, 5, 7, 8, 10, 11]),                             # 다리 전체 (다리 길이)
    ], 1)
    (np.clip(reg, 0, 1) * 255).round().astype(np.uint8).tofile(os.path.join(OUT, f'{sex}-regions.bin'))

    # 기준 정점: 기본 자세에서 고르고, 화면에서는 그 정점의 높이로 단면을 잘라 잰다
    v = M['v'].numpy(); J = M['J'].numpy() @ v; bot = v[:, 1].min()
    near = lambda p, mask: int(np.where(mask)[0][np.argmin(np.linalg.norm(v[mask] - p, axis=1))])
    front = (np.abs(v[:, 0]) < 0.01) & (v[:, 2] > J[3, 2])
    lm = {
        'crotch': int(M['crotch'][v[M['crotch'].numpy(), 1].argmin()]),
        'waist': near(np.array([0, J[0, 1] + 0.75 * (J[3, 1] - J[0, 1]), 0.2]), front),  # 바지 허리 (배꼽 조금 아래)
        'belly': near(np.array([0, J[3, 1] + 0.3 * (J[6, 1] - J[3, 1]), 0.2]), front),   # 배가 가장 나오는 곳
        'chest': near(np.array([0, J[9, 1] - 0.03, 0.2]), front),
        'bust': near(np.array([0, J[9, 1] + bust_dy[sex], 0.2]), front),                  # 가슴 둘레 높이
        'hip': near(np.array([0, J[1, 1] - 0.04, -0.2]), (np.abs(v[:, 0]) < 0.01) & (v[:, 2] < J[0, 2])),  # 엉덩이 둘레 높이
        'thigh': near(J[1] + 0.25 * (J[4] - J[1]), W.argmax(1) == 1),
        'arm': near(J[16] + 0.45 * (J[18] - J[16]), W.argmax(1) == 16),
    }
    meta[sex] = lm
    print(sex, {k: round(float((v[i, 1] - bot) / (v[:, 1].max() - bot)), 3) for k, i in lm.items()})
json.dump(meta, open(os.path.join(OUT, 'parts.json'), 'w'), ensure_ascii=False)
print('ok')
