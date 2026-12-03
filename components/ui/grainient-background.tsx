import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

// UbatKu — CSS approximation of ReactBits Grainient (no WebGL/ogl).
// Fixed ambient teal wash + static grain behind all content. The old
// AuroraBackground stays in the repo so this visual can be reverted by
// switching the import in app/layout.tsx.
interface GrainientBackgroundProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function GrainientBackground({
  className,
  children,
  ...props
}: GrainientBackgroundProps) {
  return (
    <div
      className={cn(
        "relative isolate min-h-screen bg-teal-50 print:bg-white print:min-h-0",
        className,
      )}
      {...props}
    >
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden print:hidden"
      >
        <div className="grainient-wash grainient-wash-a" />
        <div className="grainient-wash grainient-wash-b" />
        <div className="grainient-grain" />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
