import { Component, type ErrorInfo, type ReactNode } from "react"
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: "",
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "Unexpected error",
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
      return (
        <div className="flex min-h-svh items-center justify-center p-6">
          <div className="flex max-w-md flex-col gap-4">
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertTitle>কিছু একটা সমস্যা হয়েছে / Something went wrong</AlertTitle>
              <AlertDescription>{this.state.message}</AlertDescription>
            </Alert>
            <Button onClick={this.handleReload}>
              <RotateCcwIcon data-icon="inline-start" />
              পুনরায় লোড করুন / Reload App
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
