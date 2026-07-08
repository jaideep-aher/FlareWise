"use client";

import { useState } from "react";
import { STORAGE_KEYS } from "@/lib/storage";
import type { AnalysisResult } from "@/lib/types";

export function useSavedAnalysis() {
  const [analysis] = useState<AnalysisResult | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem(STORAGE_KEYS.analysis);
    return saved ? (JSON.parse(saved) as AnalysisResult) : null;
  });

  const ready = true;

  return { analysis, ready };
}
