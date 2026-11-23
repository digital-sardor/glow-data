"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { FeatureKey } from "../../lib/features";

const AccessContext = createContext<readonly FeatureKey[]>([]);

export function FeatureProvider({ open, children }: { open: FeatureKey[]; children: ReactNode }) {
  return <AccessContext.Provider value={open}>{children}</AccessContext.Provider>;
}

// Клиентский вид получает результат из того же реестра, что и серверные действия.
export function useCan(feature: FeatureKey) {
  return useContext(AccessContext).includes(feature);
}
