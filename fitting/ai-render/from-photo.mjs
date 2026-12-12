import { gen } from './gen.mjs';
const [photo, out] = process.argv.slice(2);
await gen({ images: [photo], prompt: `Turn the person in this photo into a featureless retail display mannequin that has THIS PERSON'S exact body: same sex, height proportions, shoulder width, chest, belly, waist, hips, arm and leg thickness. If the person is heavy or has a belly, the mannequin must too. Do not make it slimmer or idealized.
Mannequin: smooth matte light warm-beige surface, no face, no hair, no clothes, no nipples, abstract smooth body.
Pose: standing straight facing the camera directly, arms relaxed and slightly away from the body (about 15 degrees), feet hip-width apart.
Framing: whole body from head to feet centered with a small margin, camera at chest height, no perspective distortion. Plain pure white seamless background, soft even studio light.`, out: out + '-beige.png' });
await gen({ images: [out + '-beige.png'], prompt: `Recolor the mannequin in this image to a flat, uniform chroma-key green (#00FF00) with no shading variation.
Keep the exact same pose, silhouette, size, position, camera framing and the white background. Change nothing else.`, out: out + '-green.png' });
