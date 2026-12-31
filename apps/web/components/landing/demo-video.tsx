"use client";

import { IconPause, IconPlay } from "@/components/app/icons";
import { useEffect, useRef, useState } from "react";
import { Button } from "@tallyline/silver-lining/react";

const POSTER = "/landing/product-demo-poster.webp";
const VIDEO = "/landing/product-demo.mp4";

// The clip is muted and looping, so autoplay is safe. It starts from an effect
// instead of an attribute so reduced-motion visitors never get motion before
// the preference is read.
export function DemoVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const wantsPlayRef = useRef(true);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (query.matches) {
        video.pause();
        setPlaying(false);
        return;
      }
      if (wantsPlayRef.current && video.paused) {
        void video.play().catch(() => setPlaying(false));
      }
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      wantsPlayRef.current = true;
      void video.play().catch(() => setPlaying(false));
    } else {
      wantsPlayRef.current = false;
      video.pause();
    }
  };

  return (
    <figure className="min-w-0">
      <div className="sl-bezel-deco sl-glass-overlay group relative overflow-hidden rounded-lg">
        <div className="flex items-center gap-2 border-b border-lining-faint bg-surface-2 px-3 py-2.5">
          <span aria-hidden="true" className="flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-lining-strong" />
            <span className="h-2 w-2 rounded-full bg-lining" />
            <span className="h-2 w-2 rounded-full bg-lining-faint" />
          </span>
          <span className="mx-auto truncate rounded-pill bg-surface-1 px-3 py-0.5 font-mono text-micro text-ink-subtle">
            tallyline.app / review
          </span>
          <span aria-hidden="true" className="w-8 shrink-0" />
        </div>
        <div className="relative bg-surface-1">
          <video
            ref={videoRef}
            src={VIDEO}
            poster={POSTER}
            width={1600}
            height={900}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label="Product demo"
            aria-describedby="product-demo-caption"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            className="block h-auto w-full bg-surface-1"
          />
          <span className="absolute bottom-3 right-3">
            <Button
              variant="secondary"
              size="sm"
              sheen={false}
              icon={playing ? <IconPause weight="fill" /> : <IconPlay weight="fill" />}
              onClick={toggle}
              aria-label={playing ? "Pause product demo" : "Play product demo"}
              className="sl-glass-overlay"
            >
              {playing ? "Pause" : "Play"}
            </Button>
          </span>
        </div>
      </div>
      <figcaption id="product-demo-caption" className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm leading-snug text-ink-muted">
        <span className="font-mono text-micro uppercase tracking-wider text-accent">Real seeded workspace</span>
        <span>Approve agent work from the review queue. Recorded in one take.</span>
      </figcaption>
    </figure>
  );
}
