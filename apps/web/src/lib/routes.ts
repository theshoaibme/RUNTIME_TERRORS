import type { NavSection, RoleId } from "@/types/ops"

export const LOGIN_PATH = "/login"

export const NAV_TO_PATH: Record<NavSection, string> = {
  overview: "/dashboard",
  sli: "/sli",
  attribution: "/attribution",
  recovery: "/recovery",
  agent: "/agent",
  alerts: "/alerts",
  profile: "/profile",
}

const PATH_TO_NAV: Record<string, NavSection> = {
  "/": "overview",
  "/dashboard": "overview",
  "/sli": "sli",
  "/attribution": "attribution",
  "/recovery": "recovery",
  "/agent": "agent",
  "/alerts": "alerts",
  "/profile": "profile",
}

export const ROLE_NAV: Record<RoleId, NavSection[]> = {
  sre: ["overview", "sli", "attribution", "recovery", "agent", "alerts", "profile"],
  platform: ["overview", "attribution", "recovery", "sli", "agent", "profile"],
  owner: ["overview", "attribution", "recovery", "alerts", "profile"],
  manager: ["overview", "sli", "alerts", "profile"],
}

export function canRoleAccessNav(role: RoleId, nav: NavSection): boolean {
  return ROLE_NAV[role]?.includes(nav) ?? false
}

export function pathToNav(pathname: string): { nav: NavSection; known: boolean } {
  const normalized = pathname.replace(/\/+$/, "") || "/"
  const found = PATH_TO_NAV[normalized]
  if (found) return { nav: found, known: true }
  return { nav: "overview", known: false }
}

export function syncUrlPath(path: string, replace = false): void {
  if (typeof window === "undefined") return
  if (window.location.pathname === path) return
  if (replace) {
    window.history.replaceState(null, "", path)
  } else {
    window.history.pushState(null, "", path)
  }
}
