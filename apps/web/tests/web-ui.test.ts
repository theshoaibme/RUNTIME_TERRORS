import { describe, expect, it } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { UI_TEXT } from "../src/i18n/translations"
import { canRoleAccessNav, NAV_TO_PATH, pathToNav, ROLE_NAV } from "../src/lib/routes"
import { toBackendRole } from "../src/lib/backend-sync"

function collectTsxFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...collectTsxFiles(full))
    else if (entry.name.endsWith(".tsx")) out.push(full)
  }
  return out
}

describe("Web UI, RBAC Routing & AGENTS.md compliance", () => {
  it("has 100% en and bn translation parity in UI_TEXT", () => {
    const keys = Object.keys(UI_TEXT) as Array<keyof typeof UI_TEXT>
    expect(keys.length).toBeGreaterThan(300)
    for (const key of keys) {
      const entry = UI_TEXT[key]
      expect(entry.en.trim().length).toBeGreaterThan(0)
      expect(entry.bn.trim().length).toBeGreaterThan(0)
    }
  })

  it("enforces zero decorative border- or shadow- classes in pages/ and components/ops/", () => {
    const pages = collectTsxFiles(resolve(import.meta.dir, "../src/pages"))
    const opsComponents = collectTsxFiles(resolve(import.meta.dir, "../src/components/ops"))
    const files = [...pages, ...opsComponents]
    expect(files.length).toBeGreaterThan(10)
    for (const f of files) {
      const content = readFileSync(f, "utf-8")
      expect(content).not.toMatch(/\bborder(-[a-z0-9]+)?\b/)
      expect(content).not.toMatch(/\bshadow(-[a-z0-9]+)?\b/)
    }
  })

  it("enforces title-only page and card headers without CardDescription in pages/ and StatCards", () => {
    const pages = collectTsxFiles(resolve(import.meta.dir, "../src/pages"))
    const statCards = resolve(import.meta.dir, "../src/components/ops/StatCards.tsx")
    for (const f of [...pages, statCards]) {
      const content = readFileSync(f, "utf-8")
      expect(content).not.toMatch(/<CardDescription\b/)
    }
  })

  it("enforces RBAC route mapping across all roles", () => {
    expect(NAV_TO_PATH.overview).toBe("/dashboard")
    expect(pathToNav("/dashboard")).toEqual({ nav: "overview", known: true })
    expect(pathToNav("/observability")).toEqual({ nav: "observability", known: true })
    expect(pathToNav("/pir")).toEqual({ nav: "pir", known: true })

    expect(canRoleAccessNav("sre", "agent")).toBe(true)
    expect(canRoleAccessNav("super_admin", "sli")).toBe(true)
    expect(canRoleAccessNav("super_admin", "agent")).toBe(true)
    expect(canRoleAccessNav("super_admin", "pir")).toBe(true)
    expect(ROLE_NAV.super_admin.length).toBe(Object.keys(NAV_TO_PATH).length)
    expect(toBackendRole("super_admin")).toBe("super-admin")
    expect(canRoleAccessNav("platform", "sli")).toBe(true)
    expect(canRoleAccessNav("owner", "sli")).toBe(false)
    expect(canRoleAccessNav("manager", "agent")).toBe(false)
    expect(canRoleAccessNav("manager", "observability")).toBe(true)
    expect(ROLE_NAV.manager).not.toContain("attribution")
  })
})
