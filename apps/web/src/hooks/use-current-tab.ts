"use client";

import { usePathname } from "next/navigation";

import type { RouteId } from "@/config/routes";
import { findCurrentTab } from "@/lib/navigation";

export function useCurrentTab(tabs: RouteId[]) {
  return findCurrentTab(tabs, usePathname() ?? "/");
}
