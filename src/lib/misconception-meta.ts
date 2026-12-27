import type { MisconceptionCategory } from "@/types";

export interface MisconceptionCategoryMeta {
  label: string;
  shortDescription: string;
  badgeClasses: string;
}

export const MISCONCEPTION_CATEGORY_META: Record<
  MisconceptionCategory,
  MisconceptionCategoryMeta
> = {
  missing_prerequisite: {
    label: "Missing Prerequisite",
    shortDescription:
      "The explanation omitted a foundational rule needed to derive the answer.",
    badgeClasses: "border-slate-300 bg-slate-100 text-slate-800",
  },
  overgeneralization: {
    label: "Overgeneralization",
    shortDescription:
      "A rule was stated too broadly and fails when transferred to a new structure or context.",
    badgeClasses: "border-amber-300 bg-amber-100 text-amber-900",
  },
  causal_reversal: {
    label: "Causal Reversal",
    shortDescription:
      "Cause and effect or action-reaction subjects were inverted or collapsed incorrectly.",
    badgeClasses: "border-rose-300 bg-rose-100 text-rose-900",
  },
  boundary_blindness: {
    label: "Boundary Blindness",
    shortDescription:
      "The mental model breaks at base cases, zero/negative edges, or termination limits.",
    badgeClasses: "border-orange-300 bg-orange-100 text-orange-900",
  },
  surface_memorization: {
    label: "Surface Memorization",
    shortDescription:
      "Terminology was repeated without the underlying mechanism or causal constraint.",
    badgeClasses: "border-indigo-300 bg-indigo-100 text-indigo-900",
  },
};
