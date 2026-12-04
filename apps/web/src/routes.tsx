import { Navigate, Route, Routes } from "react-router-dom"
import { NAV_TO_PATH } from "@/lib/routes"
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

function ProtectedRoute() {
  const { currentUser } = useOps()
  if (!currentUser) return <Navigate to="/login" replace />
  return <OpsShell />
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
      {Object.values(NAV_TO_PATH).map((path) => (
        <Route key={path} path={path} element={<ProtectedRoute />} />
      ))}
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/docs" element={<ApiDocsPage />} />
      <Route path="/api-docs" element={<ApiDocsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
