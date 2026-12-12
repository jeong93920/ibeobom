# 세부 체형 슬라이더용 데이터: 정점마다 부위 가중치와, 치수를 잴 기준 정점
# 슬라이더는 체형값을 섞지 않고 화면에서 그 부위만 직접 늘리고 줄인다 (허리를 늘리면 허리만, 다리는 다리만).
# python smpl_parts.py → web/{m,f}-regions.bin, web/parts.json (로컬 전용, git에 올리지 않는다)
import os, json, numpy as np, torch, smpl_sil as S

OUT = os.path.join(S.HERE, 'web')
REGIONS = ['다리 왼', '다리 오른', '팔 왼', '팔 오른', '몸통', '쇄골 왼', '쇄골 오른', '팔 전체 왼', '팔 전체 오른', '다리 전체']
meta = {'regions': REGIONS, 'density': S.DENSITY}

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
        'thigh': near(J[1] + 0.25 * (J[4] - J[1]), W.argmax(1) == 1),
        'arm': near(J[16] + 0.45 * (J[18] - J[16]), W.argmax(1) == 16),
    }
    meta[sex] = lm
    print(sex, {k: round(float((v[i, 1] - bot) / (v[:, 1].max() - bot)), 3) for k, i in lm.items()})
json.dump(meta, open(os.path.join(OUT, 'parts.json'), 'w'), ensure_ascii=False)
print('ok')
