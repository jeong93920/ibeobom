import { gen } from './gen.mjs';
const p = 'Remove every small nipple bump: the chest area must be perfectly smooth and featureless like a polished egg, with no points, dots or bumps. Keep everything else in the image exactly the same, pixel-aligned (pose, body, underwear, colors, framing, background).';
await gen({ images: ['uw-female2.png'], prompt: p + ' The bra top cups must look like thick smooth molded foam with no visible points.', out: 'uw-female3.png' });
await gen({ images: ['uw-male2.png'], prompt: p, out: 'uw-male3.png' });
