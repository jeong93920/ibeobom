# 정점마다 각 부위에 속하는 정도(0~255)를 Anny 뼈 가중치로 뽑는다 → regions.bin (uint8, 정점당 7개)
# 순서: 0 머리, 1 손, 2 발, 3 몸통, 4 팔, 5 다리, 6 목
# 마네킹 코드가 부위마다 따로 단면을 잘라 다듬는 데 쓴다 (왼쪽·오른쪽은 x 부호로 나눈다)
import sys, numpy as np, anny
m = anny.Anny(local_changes='default', extrapolate_phenotypes=True)
L, P = m.bone_labels, m.bone_parents
def under(i, roots):  # 이 뼈 또는 조상 중에 roots가 있으면
    while i >= 0:
        if L[i] in roots: return True
        i = P[i]
    return False
LR = lambda *names: {f'{n}.{s}' for n in names for s in 'LR'}
groups = [
    lambda b: under(b, {'head'}),
    lambda b: under(b, LR('wrist')),
    lambda b: under(b, LR('foot')),
    lambda b: L[b] in {'root', 'spine01', 'spine02', 'spine03', 'spine04', 'spine05'} | LR('pelvis', 'clavicle', 'shoulder01'),
    lambda b: L[b] in LR('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02'),
    lambda b: L[b] in LR('upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02'),
    lambda b: L[b] in {'neck01', 'neck02', 'neck03'},
]
idx = m.vertex_bone_indices.numpy(); w = m.vertex_bone_weights.numpy()
out = np.zeros((idx.shape[0], len(groups)), np.float32)
for g, f in enumerate(groups):
    out[:, g] = (w * np.vectorize(lambda b: f(int(b)))(idx)).sum(1)
print('합계 확인', out.sum(1).min().round(3), out.sum(1).max().round(3))
print({n: int((out[:, k] > .5).sum()) for k, n in enumerate(['머리', '손', '발', '몸통', '팔', '다리', '목'])})
(np.clip(out, 0, 1) * 255).round().astype(np.uint8).tofile(sys.argv[1] + '/regions.bin')
