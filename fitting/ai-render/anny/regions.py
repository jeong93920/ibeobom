# 정점마다 머리·손·발·몸통에 속하는 정도(0~255)를 뽑는다 → regions.bin (uint8, 정점당 4개)
# 마네킹 껍데기(달걀 머리, 매끈한 손발)를 그 부위에만 씌우는 데 쓴다
import sys, numpy as np, anny
m = anny.Anny(local_changes='default', extrapolate_phenotypes=True)
L, P = m.bone_labels, m.bone_parents
def under(i, roots):
    while i >= 0:
        if L[i] in roots: return True
        i = P[i]
    return False
groups = [{'head'}, {'wrist.L', 'wrist.R'}, {'foot.L', 'foot.R'}]
idx = m.vertex_bone_indices.numpy(); w = m.vertex_bone_weights.numpy()
out = np.zeros((idx.shape[0], 4), np.float32)
for g, roots in enumerate(groups):
    mask = np.vectorize(lambda b: under(int(b), roots))(idx)
    out[:, g] = (w * mask).sum(1)
TORSO = {'root', 'pelvis.L', 'pelvis.R', 'spine01', 'spine02', 'spine03', 'spine04', 'spine05'}  # 몸통 뼈만 (자식 뼈 제외)
mask = np.vectorize(lambda b: L[int(b)] in TORSO)(idx); out[:, 3] = (w * mask).sum(1)
print('torso', (out[:, 3] > .5).sum())
print('head', (out[:, 0] > .5).sum(), 'hand', (out[:, 1] > .5).sum(), 'foot', (out[:, 2] > .5).sum())
(np.clip(out, 0, 1) * 255).round().astype(np.uint8).tofile(sys.argv[1] + '/regions.bin')
