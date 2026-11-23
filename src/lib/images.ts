import { CATEGORY_META, type NeedCategory } from "./constants";

/** Deterministic category image pick — stable per need id. */
export function needImage(need: { id: string; category: NeedCategory }): string {
  const images = CATEGORY_META[need.category].images;
  let h = 0;
  for (let i = 0; i < need.id.length; i++) h = (h * 31 + need.id.charCodeAt(i)) | 0;
  return images[Math.abs(h) % images.length];
}
