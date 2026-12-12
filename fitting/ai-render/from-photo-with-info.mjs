import { gen } from './gen.mjs';
const [photo, body, out] = process.argv.slice(2);
await gen({ images: [photo], prompt: `Make a plus-size-capable smooth beige body form (like a tailor's full-body dress form / realistic body-double mannequin) that is a 1:1 body copy of the person in this photo.
User-entered body info: ${body}.
Copy the real silhouette exactly, including the protruding round belly, love handles, chest and arm/leg thickness seen in the photo. Do NOT slim, flatten or idealize the stomach. Real body proportions, not a fashion mannequin.
Surface: smooth matte light warm-beige, no face details, no hair, no clothes, no nipples.
Pose: standing straight facing the camera directly, arms relaxed and slightly away from the body (about 15 degrees), feet hip-width apart.
Framing: whole body head to feet centered with small margin, camera at chest height. Plain pure white seamless background, soft even studio light.`, out: out + '-beige.png' });
