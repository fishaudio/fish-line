import { Button } from "@fishaudio/design/button";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  /** Changing this clears a caught error (navigating to another section). */
  resetKey: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
  resetKey: string;
}

/** Keeps a failing screen from taking the whole app down; the navigation stays usable. */
export class RouteBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Screen failed to render", error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 pb-3 text-center"
      >
        <h1 className="font-heading text-head-4 text-semantic-v2-text-title">
          This screen hit a problem
        </h1>
        <p className="max-w-sm font-description text-sm leading-5 text-semantic-v2-text-description">
          Your calls are not affected. Reload the page to try again.
        </p>
        <Button variant="secondary" size="36" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}
