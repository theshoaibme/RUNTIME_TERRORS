import { LandingArchitecture } from "@/components/landing/LandingArchitecture"
import { LandingFooter } from "@/components/landing/LandingFooter"
import { LandingHeader } from "@/components/landing/LandingHeader"

type LandingPageProps = {
  onLogin: () => void
}

export function LandingPage({ onLogin }: LandingPageProps) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <LandingHeader onLogin={onLogin} />
      <main className="flex-1">
        <LandingArchitecture onLogin={onLogin} />
      </main>
      <LandingFooter onLogin={onLogin} />
    </div>
  )
}
