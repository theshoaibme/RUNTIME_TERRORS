import type { UserAccount } from "@/types/ops"

export const INITIAL_USERS: UserAccount[] = [
  {
    id: "usr-super-admin-01",
    name: { bn: "সিস্টেম অ্যাডমিন", en: "System Super Admin" },
    email: "admin@chabagan.ops",
    password: "demo",
    role: "super_admin",
    team: "Platform Security & Governance",
    phone: "+880 1711-000100",
  },
  {
    id: "usr-sre-01",
    name: { bn: "আরিফ রহমান", en: "Arif Rahman" },
    email: "sre@chabagan.ops",
    password: "demo",
    role: "sre",
    team: "Core Reliability",
    phone: "+880 1711-000101",
  },
  {
    id: "usr-plat-01",
    name: { bn: "নুসরাত জাহান", en: "Nusrat Jahan" },
    email: "platform@chabagan.ops",
    password: "demo",
    role: "platform",
    team: "Service Mesh & Platform",
    phone: "+880 1711-000102",
  },
  {
    id: "usr-owner-01",
    name: { bn: "তানভীর আহমেদ", en: "Tanvir Ahmed" },
    email: "owner@chabagan.ops",
    password: "demo",
    role: "owner",
    team: "Ledger & Payments",
    phone: "+880 1711-000103",
  },
  {
    id: "usr-mgr-01",
    name: { bn: "ফারহানা করিম", en: "Farhana Karim" },
    email: "manager@chabagan.ops",
    password: "demo",
    role: "manager",
    team: "Engineering Operations",
    phone: "+880 1711-000104",
  },
]
