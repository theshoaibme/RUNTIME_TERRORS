import { LandingArchitecture } from "@/components/landing/LandingArchitecture"
import { LandingFooter } from "@/components/landing/LandingFooter"
import { LandingHeader } from "@/components/landing/LandingHeader"

export function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <LandingHeader />
      <main className="flex-1">
        <LandingArchitecture />
      </main>
      <LandingFooter />
    </div>
  )
}
