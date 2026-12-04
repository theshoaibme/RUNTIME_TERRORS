import { LanguageProvider } from "@/i18n/context"
import { OpsProvider } from "@/context/OpsContext"
import { ErrorBoundary } from "@/components/ErrorBoundary"
import { OpsShell } from "@/components/OpsShell"

export function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <OpsProvider>
          <OpsShell />
        </OpsProvider>
      </LanguageProvider>
    </ErrorBoundary>
  )
}

export default App
