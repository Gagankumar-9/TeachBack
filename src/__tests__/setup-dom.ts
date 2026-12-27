if (typeof window !== "undefined") {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class ResizeObserver {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }

  if (typeof globalThis.DOMMatrixReadOnly === "undefined") {
    class PolyfillDOMMatrixReadOnly {
      m11 = 1;
      m12 = 0;
      m21 = 0;
      m22 = 1;
      m41 = 0;
      m42 = 0;
      a = 1;
      b = 0;
      c = 0;
      d = 1;
      e = 0;
      f = 0;
    }

    Object.defineProperty(globalThis, "DOMMatrixReadOnly", {
      configurable: true,
      writable: true,
      value: PolyfillDOMMatrixReadOnly,
    });
  }
}
