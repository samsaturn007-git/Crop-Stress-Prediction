"use client";

import dynamic from "next/dynamic";

export const FieldMap = dynamic(
  () => import("./field-map").then((m) => m.FieldMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="w-full rounded-2xl bg-surface-container-low animate-shimmer"
        style={{ height: 380 }}
      />
    ),
  },
);
