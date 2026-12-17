"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "lokahita_saved_needs_v1";

export function useSavedNeeds() {
  const [savedIds, setSavedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedIds(parsed.filter((id): id is string => typeof id === "string"));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleSaved = useCallback((needId: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(needId);
      const next = exists ? prev.filter((id) => id !== needId) : [...prev, needId];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const isSaved = useCallback((needId: string) => savedIds.includes(needId), [savedIds]);

  return { savedIds, toggleSaved, isSaved };
}
