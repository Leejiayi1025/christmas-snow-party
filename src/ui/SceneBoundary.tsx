import { Component, type ReactNode } from 'react';

/** Whether this browser/device can create a WebGL2 context (three r160+ requires WebGL2). */
export function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    // release the probe context right away
    const lose = (gl as WebGL2RenderingContext).getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

interface SceneBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface SceneBoundaryState {
  failed: boolean;
}

/**
 * Catches WebGL / 3D chunk errors so a phone without WebGL2 (or a flaky chunk download)
 * never ends up on a blank screen: the rest of the UI stays usable.
 */
export class SceneBoundary extends Component<SceneBoundaryProps, SceneBoundaryState> {
  state: SceneBoundaryState = { failed: false };

  static getDerivedStateFromError(): SceneBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.warn('3D scene unavailable, showing fallback', error);
  }

  render() {
    if (this.state.failed) return this.props.fallback ?? null;
    return this.props.children;
  }
}
