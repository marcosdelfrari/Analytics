import Image from "next/image";
import Link from "next/link";

const BRAND_LOGO = "/lotusfractal.webp";

export function BrandMark({
  compact = false,
  href,
  priority = false,
}: {
  compact?: boolean;
  href?: string;
  priority?: boolean;
}) {
  const size = compact ? 24 : 28;

  const content = (
    <span className="inline-flex shrink-0 items-center">
      <Image
        src={BRAND_LOGO}
        alt="Fractal"
        width={size}
        height={size}
        priority={priority}
        className={`shrink-0 ${compact ? "h-6 w-6" : "h-7 w-7"}`}
      />
    </span>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="inline-flex shrink-0 cursor-pointer items-center"
        aria-label="Fractal"
      >
        {content}
      </Link>
    );
  }

  return content;
}