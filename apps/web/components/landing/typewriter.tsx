"use client";

import { useEffect, useState } from "react";

const INITIAL_HOLD_MS = 1_400;
const WORD_HOLD_MS = 1_200;
const DELETE_MS = 28;
const TYPE_MS = 55;
const WORD_GAP_MS = 180;

/**
 * Cycles each word once and stops on the last one within five seconds.
 * The finite pass keeps automatic motion under the WCAG 2.2.2 threshold.
 * The first word renders on the server, so the H1 has text before hydration.
 */
export function Typewriter({ words }: { words: readonly string[] }) {
  const first = words[0] ?? "";
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), first);
  const [display, setDisplay] = useState(first);

  useEffect(() => {
    if (words.length < 2) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let wordIndex = 0;
    let charIndex = first.length;
    let deleting = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const clear = () => {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    };

    const reset = () => {
      clear();
      wordIndex = 0;
      charIndex = first.length;
      deleting = true;
      setDisplay(first);
    };

    const step = () => {
      if (query.matches) {
        reset();
        return;
      }
      const word = words[wordIndex] ?? first;
      if (!deleting) {
        charIndex += 1;
        setDisplay(word.slice(0, charIndex));
        if (charIndex >= word.length) {
          if (wordIndex === words.length - 1) {
            timer = undefined;
            return;
          }
          deleting = true;
          timer = setTimeout(step, WORD_HOLD_MS);
          return;
        }
        timer = setTimeout(step, TYPE_MS);
        return;
      }
      charIndex -= 1;
      if (charIndex <= 0) {
        deleting = false;
        wordIndex += 1;
        charIndex = 0;
        timer = setTimeout(step, WORD_GAP_MS);
        return;
      }
      setDisplay(word.slice(0, charIndex));
      timer = setTimeout(step, DELETE_MS);
    };

    const start = () => {
      clear();
      if (query.matches) {
        reset();
        return;
      }
      wordIndex = 0;
      charIndex = first.length;
      deleting = true;
      setDisplay(first);
      timer = setTimeout(step, INITIAL_HOLD_MS);
    };

    start();
    query.addEventListener("change", start);
    return () => {
      clear();
      query.removeEventListener("change", start);
    };
  }, [first, words]);

  return (
    <span aria-hidden="true" className="inline-grid align-baseline text-accent">
      <span className="invisible col-start-1 row-start-1">{longest}</span>
      <span data-landing-word={display} className="col-start-1 row-start-1">
        {display}
      </span>
    </span>
  );
}
