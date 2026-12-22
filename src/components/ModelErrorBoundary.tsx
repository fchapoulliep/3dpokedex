import React from "react";

/**
 * Catches a model that fails to load or to draw (a missing or broken .glb, no
 * WebGL), so that the page says so instead of the whole app going blank.
 * This file is the same in every dex.
 */
class ModelErrorBoundary extends React.Component<
  { onError: () => void; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default ModelErrorBoundary;
