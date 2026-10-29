// PkgThumb: shared cropped package thumbnail rendered by the Packages list, the PackageEditor, the
// PackageCard storefront tile and the Reviews screen.
// It lives in one module because the whole catalog is photographed as a few studio set shots, so every
// surface frames a SKU by cropping into the object it actually is rather than swapping distinct images.
import type { Focus } from './packagesData';

// ------------------------------------------------------------------ crop presets

/**
 * The catalog is shot as a handful of studio set photographs, so a thumbnail is produced by cropping
 * into the object the SKU actually is. Shared by the package list, the editor and the storefront sandbox.
 */
const CROP: Record<Focus, [number, number, number]> = {
  wide: [1, 0, 0],
  tin: [1.55, -10, 6],
  bowl: [1.75, 24, 10],
  whisk: [2.3, 30, -16],
  scoop: [1.9, 2, 28],
  pour: [1.15, 0, 0],
};

/** Package thumbnail: an overflow-hidden frame (sized by `className`) wrapping a studio image scaled and offset by the `focus` crop preset; `focus` defaults to the identity 'wide' crop and `alt` defaults to empty. */
export function PkgThumb({
  img,
  focus = 'wide',
  className = '',
  alt = '',
}: {
  img: string;
  focus?: Focus;
  className?: string;
  alt?: string;
}) {
  // CROP entries are [scale, translateX%, translateY%] applied to the oversized image inside the clipped frame.
  const [s, x, y] = CROP[focus];
  return (
    <span className={`relative block overflow-hidden bg-slate-100 ${className}`}>
      <img src={img} alt={alt} className="w-full h-full object-cover" style={{ transform: `scale(${s}) translate(${x}%, ${y}%)` }} />
    </span>
  );
}
