# 브라우저에서 SMPL 몸을 바로 계산할 수 있게 데이터를 뽑는다 (로컬 전용: 결과 파일은 git·사이트에 올리지 않는다)
# 자세가 고정이면 SMPL 몸은 "기본 몸 + 체형값 × 방향"의 합이라서, 마네킹 자세로 미리 돌려 둔 방향만 있으면 된다.
# 키·몸무게 → 체형값은 미리 표로 풀어 둔다 (한국인 머리·다리 비율 포함)
# python smpl_web.py → web/{m,f}.bin, web/faces.bin, web/table.json
import os, json, numpy as np, torch, smpl_sil as S

OUT = os.path.join(S.HERE, 'web'); os.makedirs(OUT, exist_ok=True)
HS = list(range(140, 201, 5)); KG = list(range(35, 141, 5))
torch.set_grad_enabled(True)

def batch_fit(M, cm, kg, iters=700):
    B = len(cm); cm = torch.tensor(cm, dtype=torch.float64); kg = torch.tensor(kg, dtype=torch.float64)
    beta = torch.zeros(B, S.NB, dtype=torch.float64, requires_grad=True); lhs = torch.zeros(B, 1, dtype=torch.float64, requires_grad=True)
    opt = torch.optim.Adam([beta, lhs], lr=0.05)
    S.ratios(M, M['v'])  # 턱·샅 후보 점 준비
    f, w15, Jh = M['f'], M['W'][:, 15][None, :, None], M['J'][15]
    def shape():
        v = M['v'][None] + torch.einsum('vck,bk->bvc', M['sd'], beta)
        jh = torch.einsum('v,bvc->bc', Jh, v)[:, None]
        return v + w15 * (torch.exp(lhs)[:, :, None] - 1) * (v - jh)
    def measure(v):
        a, b, c = v[:, f[:, 0]], v[:, f[:, 1]], v[:, f[:, 2]]
        vol = (a * torch.cross(b, c, dim=2)).sum((1, 2)) / 6
        top, bot = v[:, :, 1].max(1).values, v[:, :, 1].min(1).values; H = top - bot
        chin = v[:, M['chin'], 1].min(1).values; crotch = v[:, M['crotch'], 1].min(1).values
        return H * 100, vol.abs() * S.DENSITY, H / (top - chin), (crotch - bot) / H
    for it in range(iters):
        h, m, hi, lr = measure(shape())
        loss = (((h - cm) / 0.3) ** 2 + ((m - kg) / 0.3) ** 2 + ((hi - S.HEAD_IDX) / 0.03) ** 2 + ((lr - S.LEG_RATIO) / 0.002) ** 2).sum() + 0.05 * (beta ** 2).sum()
        opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad(): h, m, hi, lr = measure(shape())
    return beta.detach(), torch.exp(lhs).detach()[:, 0], h, m, hi, lr

# 체형표는 자세와 상관없다: 이미 있으면 다시 풀지 않는다 (--refit으로 강제)
import sys
TP = os.path.join(OUT, 'table.json'); REFIT = '--refit' in sys.argv or not os.path.exists(TP)
table = {'H': HS, 'KG': KG, 'nb': S.NB} if REFIT else json.load(open(TP))
for sex in ['m', 'f']:
    M = S.load(sex)
    with torch.no_grad():  # 마네킹 자세로 돌린 기본 몸과 방향들 (체형값 1, 머리 2배일 때와의 차이)
        pose = S.pose_mannequin(); z = torch.zeros(S.NB, dtype=torch.float64)
        P0 = S.forward(M, z, pose)
        dirs = [S.forward(M, torch.eye(S.NB, dtype=torch.float64)[k], pose) - P0 for k in range(S.NB)]
        dirs.append(S.forward(M, z, pose, hs=torch.tensor(2.0, dtype=torch.float64)) - P0)
    np.stack([P0.numpy()] + [d.numpy() for d in dirs]).astype(np.float32).tofile(os.path.join(OUT, f'{sex}.bin'))
    M['W'][:, 15].numpy().astype(np.float32).tofile(os.path.join(OUT, f'{sex}-headw.bin'))  # 머리 가중치 (마네킹 보기에서 달걀 머리로 바꿀 곳)
    if not REFIT: continue
    grid = [(h, k) for h in HS for k in KG]
    beta, hs, h, m, hi, lr = batch_fit(M, [g[0] for g in grid], [g[1] for g in grid])
    err = (h.numpy() - [g[0] for g in grid]), (m.numpy() - [g[1] for g in grid])
    print(sex, f'키 오차 최대 {np.abs(err[0]).max():.2f}cm, 몸무게 오차 최대 {np.abs(err[1]).max():.2f}kg, 체형값 최대 {beta.abs().max():.2f}, 머리 {hs.min():.2f}~{hs.max():.2f}배')
    table[sex] = {'beta': beta.numpy().reshape(len(HS), len(KG), S.NB).round(4).tolist(), 'hs': hs.numpy().reshape(len(HS), len(KG)).round(4).tolist()}
M['f'].numpy().astype(np.uint16).tofile(os.path.join(OUT, 'faces.bin'))
table['nv'] = int(M['v'].shape[0])
json.dump(table, open(os.path.join(OUT, 'table.json'), 'w'))
print('ok', OUT)
