import { useCallback } from "react";
import { useToast } from "../context/ToastContext";

/** Copies text to the clipboard and reports the outcome through a toast. */
export function useCopyToClipboard() {
  const toast = useToast();

  return useCallback(
    async (text: string, successMessage = "Copied to clipboard") => {
      try {
        await navigator.clipboard.writeText(text);
        toast.info(successMessage);
        return true;
      } catch {
        toast.error("Could not copy. Your browser blocked clipboard access.");
        return false;
      }
    },
    [toast],
  );
}
