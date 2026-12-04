import { Navigate, Route, Routes } from "react-router-dom"
import { useOps } from "@/context/OpsContext"
import { OpsShell } from "@/components/OpsShell"
import { LandingPage } from "@/pages/LandingPage"
import { LoginPage } from "@/pages/LoginPage"
import { ApiDocsPage } from "@/pages/ApiDocsPage"

function HomeRoute() {
  const { currentUser } = useOps()
  if (currentUser) return <OpsShell />
  return <LandingPage />
}

function LoginRoute() {
  const { currentUser } = useOps()
  if (currentUser) return <Navigate to="/" replace />
  return <LoginPage />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/docs" element={<ApiDocsPage />} />
      <Route path="/api-docs" element={<ApiDocsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
