import { gen } from './gen.mjs';
const keep = 'Keep everything else exactly the same and pixel-aligned: pose, body shape and size, framing, lighting, white background.';
const color = 'plain light nude-beige (#E6D3BE), matte thick cotton, no lace, no logos';
const dot = 'On the chest, paint over the two small nipple dots with the surrounding skin color so the chest is one smooth, uniform, featureless surface like an abstract display form.';
await Promise.all([
  gen({ images: ['uw-male3.png'], prompt: `${dot} ${keep}`, out: 'uw-male4.png' }),
  gen({ images: ['mq-input-a-beige.png'], prompt: `Edit this mannequin for a family-friendly clothing website. ${dot} Dress it in modest basic underwear in ${color}: a thick padded bra top with smooth molded foam cups (no points), and modest boy-short style underwear shorts with a flat smooth front and full coverage. ${keep}`, out: 'uw-female-plus.png' }),
]);
await gen({ images: ['mq-photo-d-beige.png'], prompt: `Edit this male mannequin for a family-friendly clothing website. ${dot} Dress it only in modest, slightly loose boxer shorts in ${color} with a flat smooth front (no bulge). No top. ${keep}`, out: 'uw-male-plus.png' });
