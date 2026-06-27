import { Check } from "lucide-react";
import type React from "react";

/**
 * Transient green "Saved" confirmation shown briefly in a section trigger after
 * a successful save. Purely a visual acknowledgement.
 */
export const SavedTick: React.FC = () => (
  <span className="inline-flex items-center gap-1 text-xs font-normal text-emerald-400">
    <Check className="h-3 w-3" />
    Saved
  </span>
);
