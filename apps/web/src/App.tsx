import { BrowserRouter } from "react-router-dom"
import { AnimateUIProvider } from "@animate-ui/react/provider"
import { ReducedMotionConfig } from "@animate-ui/react/utils/motion"
import { LanguageProvider } from "@/i18n/context"
import { OpsProvider } from "@/context/OpsContext"
import { ErrorBoundary } from "@/components/ErrorBoundary"
import { AppRoutes } from "@/routes"

export function App() {
  return (
    <ErrorBoundary>
      <AnimateUIProvider>
        <ReducedMotionConfig>
          <LanguageProvider>
            <OpsProvider>
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </OpsProvider>
          </LanguageProvider>
        </ReducedMotionConfig>
      </AnimateUIProvider>
    </ErrorBoundary>
  )
}

export default App
