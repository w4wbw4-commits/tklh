import { assetUrl } from "@/data/tklhCatalog";

/**
 * Attributes for a content picture. Catalog pictures are requested as WebP in
 * three widths (480 / 960 / 1600) through the storage image resizer, so the
 * stored originals are never changed; pictures that ship with the site
 * (paths starting with "/") are already WebP and are passed through.
 */
export const IMAGE_WIDTHS = [480, 960, 1600] as const;
type Kind = "thumb" | "card" | "full";
const SIZES: Record<Kind, string> = {
  thumb: "(max-width: 640px) 45vw, 240px",
  card: "(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 420px",
  full: "100vw",
};
const BOX: Record<Kind, { width: number; height: number }> = {
  thumb: { width: 480, height: 360 },
  card: { width: 960, height: 720 },
  full: { width: 1600, height: 1200 },
};
const resized = (url: string, width: number) => `${url.replace("/object/public/", "/render/image/public/")}?width=${width}&resize=contain&quality=75`;

export function catalogImg(path: string, kind: Kind = "card", eager = false) {
  return sized(assetUrl(path), path.startsWith("/"), kind, eager);
}
/** Same attributes for a picture that is already a full address, such as a provider's own photos. */
export function photoImg(url: string, kind: Kind = "card", eager = false) {
  return sized(url, false, kind, eager);
}
function sized(url: string, local: boolean, kind: Kind, eager: boolean) {
  const base = { decoding: "async" as const, loading: eager ? ("eager" as const) : ("lazy" as const), ...BOX[kind] };
  if (local || !url.includes("/object/public/")) return { src: url, ...base };
  return {
    src: resized(url, kind === "thumb" ? 480 : 960),
    srcSet: IMAGE_WIDTHS.map(w => `${resized(url, w)} ${w}w`).join(", "),
    sizes: SIZES[kind],
    ...base,
  };
}
