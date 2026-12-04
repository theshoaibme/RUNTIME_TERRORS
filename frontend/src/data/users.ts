import type { UserAccount } from "@/types/ops"

export const INITIAL_USERS: UserAccount[] = [
  {
    id: "USR-01",
    name: { bn: "তানভীর আহমেদ", en: "Tanvir Ahmed" },
    email: "tanvir@kolapata.example",
    password: "demo1234",
    role: "sre",
    team: "TEAM-PAYMENTS",
    phone: "+880 1700-000101",
  },
  {
    id: "USR-02",
    name: { bn: "ফারহানা আক্তার", en: "Farhana Akter" },
    email: "farhana@kolapata.example",
    password: "demo1234",
    role: "platform",
    team: "TEAM-PLATFORM",
    phone: "+880 1700-000102",
  },
  {
    id: "USR-03",
    name: { bn: "রাফি হাসান", en: "Rafi Hasan" },
    email: "rafi@kolapata.example",
    password: "demo1234",
    role: "owner",
    team: "TEAM-LEDGER",
    phone: "+880 1700-000103",
  },
  {
    id: "USR-04",
    name: { bn: "সাদিয়া করিম", en: "Sadia Karim" },
    email: "sadia@kolapata.example",
    password: "demo1234",
    role: "manager",
    team: "TEAM-ENGINEERING",
    phone: "+880 1700-000104",
  },
]
