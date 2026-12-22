import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  onClose: () => void;
  onError?: (msg: string) => void;
}

/** Catches lazy-chunk load failures so a flaky network never white-screens the editor. */
export class LazyBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.('Could not load that panel — check your connection and try again.');
    this.props.onClose();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
