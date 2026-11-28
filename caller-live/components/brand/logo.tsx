import Link from "next/link";
import { cn } from "@/lib/utils";

// public/caller-wordmark.png is a transparent copy of public/caller-logo.png
// (the original has an opaque light-grey background). It is used as a CSS
// mask so the wordmark takes the theme's --brand colour: logo navy in light
// mode, soft blue in dark mode.
const WORDMARK = "url(/caller-wordmark.png)";

/** The "Caller" wordmark. Size it with a height class; width follows (647:190). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Caller Live"
      className={cn("block aspect-[647/190] h-6 bg-brand", className)}
      style={{
        maskImage: WORDMARK,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
      }}
    />
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Caller Live home"
      className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Wordmark className="h-6" />
    </Link>
  );
}
