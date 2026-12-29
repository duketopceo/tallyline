import { Skeleton } from "./ui";

type ModalVariant = "palette" | "form" | "compact";

const MODAL_FRAME: Record<ModalVariant, { z: string; align: string; width: string }> = {
  palette: { z: "z-[80]", align: "pt-[12vh] max-sm:pt-[6vh]", width: "max-w-[640px]" },
  form: { z: "z-50", align: "pt-[15vh]", width: "max-w-lg" },
  compact: { z: "z-50", align: "pt-[12vh]", width: "max-w-md" },
};

// Frames render the instant a lazy dialog is requested, while its chunk
// loads — same outer geometry as the real surface so nothing shifts.
export function ModalFrame({ variant = "palette" }: { variant?: ModalVariant }) {
  const frame = MODAL_FRAME[variant];
  return (
    <div className={`fixed inset-0 ${frame.z} flex items-start justify-center bg-overlay ${frame.align}`} role="status" aria-busy="true" aria-label="Loading">
      <div className={`sl-glass-overlay sl-bezel-deco relative w-full ${frame.width} overflow-hidden rounded-md p-3 max-sm:mx-2`}>
        <Skeleton className="h-8 w-full" />
        <div className="mt-2 space-y-1.5">
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-4/5" />
        </div>
      </div>
    </div>
  );
}

export function PeekFrame() {
  return (
    <div
      className="peek-surface sl-glass-overlay fixed inset-y-0 right-0 z-40 flex w-[min(480px,100vw)] shrink-0 flex-col min-[1440px]:static min-[1440px]:z-auto min-[1440px]:w-[var(--peek-w)]"
      style={{ ["--peek-w" as string]: "480px" }}
      role="status" aria-busy="true" aria-label="Loading"
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--sl-gold-hairline)] px-5">
        <Skeleton className="h-5 w-12" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <div className="scroll-quiet min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}
