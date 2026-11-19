import type { KeyboardEvent } from "react";

/**
 * Arrow-key navigation for single-select groups (tablist, radiogroup).
 * Moves selection and focus to the neighbouring enabled item inside the same container.
 */
export function handleRovingKeyDown<T>(
  event: KeyboardEvent<HTMLElement>,
  values: readonly T[],
  current: T,
  onChange: (value: T) => void,
): void {
  const index = values.indexOf(current);
  let next = -1;

  switch (event.key) {
    case "ArrowRight":
    case "ArrowDown":
      next = (index + 1) % values.length;
      break;
    case "ArrowLeft":
    case "ArrowUp":
      next = (index - 1 + values.length) % values.length;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = values.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  const value = values[next];
  if (value === undefined) return;
  onChange(value);

  const container = event.currentTarget;
  window.requestAnimationFrame(() => {
    const items = container.querySelectorAll<HTMLElement>("[data-roving-item]");
    items[next]?.focus();
  });
}
