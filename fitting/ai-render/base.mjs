import { gen } from './gen.mjs';
const prompt = `Full-body studio product photo of a modern featureless retail display mannequin.
Smooth matte light warm-beige surface. Abstract, stylized body: smooth rounded chest with no anatomical details, no nipples, no face, no hair, no seams, no clothes.
Realistic adult proportions about 170 cm tall, slim-average build.
Standing straight, facing the camera directly, arms relaxed and slightly away from the body (about 15 degrees), feet hip-width apart.
Whole body visible from top of head to feet with a small margin, centered. Camera at chest height, orthographic-like, no perspective distortion.
Plain pure white seamless background, soft even studio lighting, very soft floor shadow.`;
await gen({ prompt, out: 'base-beige.png' });
await gen({
  images: ['base-beige.png'],
  prompt: `Recolor the mannequin in this image to a flat, uniform chroma-key green (#00FF00) with no shading variation.
Keep the exact same pose, silhouette, size, position, camera framing and the white background. Change nothing else.`,
  out: 'base-green.png',
});
