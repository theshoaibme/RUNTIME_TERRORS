import overviewXml from "@/assets/architecture/01-system-overview.drawio?raw"
import hexagonalXml from "@/assets/architecture/02-hexagonal-ports.drawio?raw"
import lifecycleXml from "@/assets/architecture/03-incident-lifecycle.drawio?raw"
import guardrailsXml from "@/assets/architecture/04-agent-safety-guardrails.drawio?raw"

export type ArchitectureViewId =
  | "overview"
  | "hexagonal"
  | "lifecycle"
  | "guardrails"

export type ArchitectureView = {
  id: ArchitectureViewId
  xml: string
  labelKey:
    | "landingDiagramOverview"
    | "landingDiagramHexagonal"
    | "landingDiagramLifecycle"
    | "landingDiagramGuardrails"
}

export const ARCHITECTURE_VIEWS: ArchitectureView[] = [
  {
    id: "overview",
    xml: overviewXml,
    labelKey: "landingDiagramOverview",
  },
  {
    id: "hexagonal",
    xml: hexagonalXml,
    labelKey: "landingDiagramHexagonal",
  },
  {
    id: "lifecycle",
    xml: lifecycleXml,
    labelKey: "landingDiagramLifecycle",
  },
  {
    id: "guardrails",
    xml: guardrailsXml,
    labelKey: "landingDiagramGuardrails",
  },
]
