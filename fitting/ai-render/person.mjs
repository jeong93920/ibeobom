import { gen } from './gen.mjs';
// 실제 사용자 사진 대신 쓰는 가상 인물. 일부러 마네킹과 자세, 체형, 배경을 다르게 함
await gen({ prompt: `Casual smartphone full-body photo of a fictional adult East Asian man, about 175 cm tall, broad shoulders, slightly heavy build with a bit of belly.
Wearing a plain gray t-shirt and blue jeans and white sneakers. Standing in a living room, body turned slightly to the side, one hand in pocket.
Whole body visible head to toe. Natural indoor light. Realistic photo.`, out: 'person-a.png', aspectRatio: '9:16' });
