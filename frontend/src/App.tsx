import { LanguageProvider } from "@/i18n/context"
import { OpsProvider } from "@/context/OpsContext"
import { OpsShell } from "@/components/OpsShell"

export function App() {
  return (
    <LanguageProvider>
      <OpsProvider>
        <OpsShell />
      </OpsProvider>
    </LanguageProvider>
  )
}

export default App
