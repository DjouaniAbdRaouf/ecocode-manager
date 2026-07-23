// The MagonShift brand mark. One source of truth so the logo is sized and
// styled identically everywhere. The mark art (LOGO-D.png → dark-icon-drawer.png)
// is designed specifically for dark backgrounds (sidebar / drawer / auth panel are
// all bg-ink). The logo is rectangular, so we fix the height and let the width
// follow the natural aspect ratio — no distortion.
export default function Logo({ size = 36, className = "" }) {
  return (
    <img
      src="/dark-icon-drawer.png"
      alt="MagonShift"
      height={size}
      style={{ height: size, width: "auto" }}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
