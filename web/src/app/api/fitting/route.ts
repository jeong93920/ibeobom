import { json, session } from '@/lib/fitting-render/session';
import { bucket, signed } from '@/lib/fitting-render/store';

// 피팅룸 첫 화면: 확정한 내 마네킹 그림과, 그 마네킹에 이미 입혀 둔 옷 그림들 (서명된 주소, 1시간)
export async function GET() {
  try {
    const s = await session();
    if (!s) return json({ error: '로그인이 필요합니다.' }, 401);
    if (!s.profile || !s.version) return json({ confirmed: false });
    const dir = `${s.user.id}/${s.version}`;
    const { data, error } = await (await bucket()).list(dir, { limit: 1000 });
    if (error) throw error;
    const names = (data ?? []).map((f) => f.name).filter((n) => n.endsWith('.png'));
    const links = await signed(names.map((n) => `${dir}/${n}`));
    const layers: Record<string, string> = {};
    for (const n of names) if (n !== 'mannequin.png') layers[n.replace(/\.png$/, '')] = links.get(`${dir}/${n}`) ?? '';
    const mannequin = links.get(`${dir}/mannequin.png`);
    if (!mannequin) return json({ confirmed: false });
    const mq = (s.detail.mannequin ?? {}) as Record<string, unknown>;
    return json({
      confirmed: true,
      version: s.version,
      mannequin,
      layers,
      body: { sex: mq.sex === 'f' ? 'f' : 'm', cm: Number(s.profile.height), kg: Number(s.profile.weight), u: mq.u ?? {}, bodyType: mq.type ?? null },
    });
  } catch {
    return json({ error: '피팅룸을 불러오지 못했어요.' }, 500);
  }
}
