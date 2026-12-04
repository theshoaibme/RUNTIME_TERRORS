import { Component, type ErrorInfo, type ReactNode } from "react"
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react"
import { UI_TEXT } from "@/i18n/translations"
import type { Language } from "@/types/ops"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

function getActiveLang(): Language {
  if (typeof window === "undefined") return "bn"
  const saved = window.localStorage.getItem("chabagan-ops-lang")
  return saved === "en" ? "en" : "bn"
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: "",
  }

  static getDerivedStateFromError(error: Error): State {
    const lang = getActiveLang()
    return {
      hasError: true,
      message: error.message || UI_TEXT.errorBoundaryFallback[lang],
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI ErrorBoundary caught:", error, info)
  }

  handleReload = () => {
    this.setState({ hasError: false, message: "" })
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      const lang = getActiveLang()
      return (
        <div className="flex min-h-svh items-center justify-center p-6">
          <div className="flex max-w-md flex-col gap-4">
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertTitle>{UI_TEXT.errorBoundaryTitle[lang]}</AlertTitle>
              <AlertDescription>{this.state.message}</AlertDescription>
            </Alert>
            <Button onClick={this.handleReload}>
              <RotateCcwIcon data-icon="inline-start" />
              {UI_TEXT.errorBoundaryReload[lang]}
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
