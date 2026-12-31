"use client";

import { useEffect, useState } from "react";

/** Cycles a word in place. The first word renders on the server, so the H1 has text before hydration. */
export function Typewriter({ words }: { words: readonly string[] }) {
  const first = words[0] ?? "";
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), first);
  const [display, setDisplay] = useState(first);

  useEffect(() => {
    if (words.length < 2) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let wordIndex = 0;
    let charIndex = first.length;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const step = () => {
      if (query.matches) {
        setDisplay(first);
        return;
      }
      const word = words[wordIndex] ?? first;
      if (!deleting) {
        charIndex += 1;
        setDisplay(word.slice(0, charIndex));
        if (charIndex >= word.length) {
          deleting = true;
          timer = setTimeout(step, 1800);
          return;
        }
        timer = setTimeout(step, 65);
        return;
      }
      charIndex -= 1;
      if (charIndex <= 0) {
        deleting = false;
        wordIndex = (wordIndex + 1) % words.length;
        charIndex = 0;
        timer = setTimeout(step, 240);
        return;
      }
      setDisplay(word.slice(0, charIndex));
      timer = setTimeout(step, 32);
    };

    const onPreference = () => {
      if (timer) clearTimeout(timer);
      if (query.matches) {
        setDisplay(first);
      } else {
        wordIndex = 0;
        charIndex = first.length;
        deleting = false;
        timer = setTimeout(step, 1400);
      }
    };

    timer = setTimeout(step, 1800);
    query.addEventListener("change", onPreference);
    return () => {
      if (timer) clearTimeout(timer);
      query.removeEventListener("change", onPreference);
    };
  }, [first, words]);

  return (
    <span aria-hidden="true" className="inline-grid align-baseline text-accent">
      <span className="invisible col-start-1 row-start-1">{longest}</span>
      <span className="col-start-1 row-start-1">{display}</span>
    </span>
  );
}
