// Car photo sets saved in public/cars: <slug>-1.webp is the exterior (main photo), 2 to 4 are interiors,
// each with a 240x180 <slug>-N-thumb.webp. The photos are used as supplied: never add a plate, flag or logo.
// A car is listed in CAR_PHOTO_SETS only once its 4 photos are in the folder; the others show «صور السيارة قريبًا».
const SLUGS: Record<string, string> = {
  "Mercedes G-Class 2025-2026": "gclass-2026",
  "Range Rover Vogue 2025": "rangerover-2025",
  "Lexus LX600 2026": "lx600-2026",
  "Mercedes S450 2024": "s450-2024",
  "BMW 735i 2024": "bmw735-2024",
  "Defender 2026": "defender-2026",
  "Mercedes E200 2025": "e200-2025",
  "BMW 520i 2026": "bmw520i-2026",
};
export const CAR_PHOTO_SETS = ["gclass-2026", "rangerover-2025", "lx600-2026", "s450-2024", "bmw735-2024", "defender-2026", "e200-2025", "bmw520i-2026"];
export const CAR_PHOTO_COUNT = 4;
export const CAR_PHOTO_SIZE = { width: 1000, height: 750 };
export const CAR_THUMB_SIZE = { width: 240, height: 180 };
export interface CarPhotoSet { full: string[]; thumbs: string[] }
export function carPhotos(en: string, year: string): CarPhotoSet | null {
  const slug = SLUGS[`${en} ${year}`];
  if (!slug || !CAR_PHOTO_SETS.includes(slug)) return null;
  const n = Array.from({ length: CAR_PHOTO_COUNT }, (_, i) => i + 1);
  return { full: n.map(i => `/cars/${slug}-${i}.webp`), thumbs: n.map(i => `/cars/${slug}-${i}-thumb.webp`) };
}
