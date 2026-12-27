// The lab can evaluate the same sign geometry off the UI thread.
export function signCanvas() {
  return typeof document === 'undefined'
    ? new OffscreenCanvas(1, 1)
    : document.createElement('canvas');
}
