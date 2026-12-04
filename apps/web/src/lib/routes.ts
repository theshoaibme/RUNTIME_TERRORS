import type { NavSection, RoleId } from "@/types/ops"

export const LOGIN_PATH = "/login"

export const NAV_TO_PATH: Record<NavSection, string> = {
  overview: "/dashboard",
  sli: "/sli",
  attribution: "/attribution",
  recovery: "/recovery",
  agent: "/agent",
  workers: "/workers",
  logs: "/logs",
  observability: "/observability",
  pir: "/pir",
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
  "/workers": "workers",
  "/logs": "logs",
  "/observability": "observability",
  "/pir": "pir",
  "/alerts": "alerts",
  "/profile": "profile",
}

export const ROLE_NAV: Record<RoleId, NavSection[]> = {
  super_admin: [
    "overview",
    "sli",
    "attribution",
    "recovery",
    "agent",
    "workers",
    "logs",
    "observability",
    "pir",
    "alerts",
    "profile",
  ],
  sre: [
    "overview",
    "sli",
    "attribution",
    "recovery",
    "agent",
    "workers",
    "logs",
    "observability",
    "pir",
    "alerts",
    "profile",
  ],
  platform: [
    "overview",
    "attribution",
    "recovery",
    "sli",
    "agent",
    "workers",
    "logs",
    "observability",
    "profile",
  ],
  owner: ["overview", "attribution", "recovery", "logs", "pir", "alerts", "profile"],
  manager: ["overview", "sli", "observability", "pir", "alerts", "profile"],
}

export type RolePermission =
  | "incident:read"
  | "incident:approve"
  | "incident:reject"
  | "incident:propose"
  | "incident:execute"
  | "incident:verify"
  | "incident:close"
  | "incident:reopen"
  | "incident:escalate"
  | "slo:configure"
  | "agent:run"
  | "agent:kill_switch"

export const ROLE_PERMISSIONS_MAP: Record<RoleId, RolePermission[]> = {
  sre: [
    "incident:read",
    "incident:propose",
    "incident:execute",
    "incident:verify",
    "incident:close",
    "incident:reopen",
    "agent:run",
    "agent:kill_switch",
  ],
  platform: [
    "incident:read",
    "incident:approve",
    "incident:reject",
    "incident:propose",
    "incident:execute",
    "incident:verify",
    "incident:close",
    "incident:reopen",
    "slo:configure",
    "agent:run",
    "agent:kill_switch",
  ],
  owner: [
    "incident:read",
    "incident:approve",
    "incident:reject",
    "incident:verify",
    "incident:close",
  ],
  manager: [
    "incident:read",
    "incident:approve",
    "incident:reject",
    "incident:escalate",
    "agent:kill_switch",
  ],
}

export function hasPermission(role: RoleId, permission: RolePermission): boolean {
  return ROLE_PERMISSIONS_MAP[role]?.includes(permission) ?? false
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
