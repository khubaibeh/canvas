export {}

declare global {
  interface ElementImage {
    close(): void
  }

  interface HTMLCanvasElement {
    content: "fallback" | "drawable"
    requestPaint(): void
    captureElementImage(element: Element): ElementImage
  }

  interface Worker {
    postMessage(message: unknown, transfer: ReadonlyArray<Transferable | ElementImage>): void
  }

  interface OffscreenCanvasRenderingContext2D {
    drawElementImage(image: ElementImage, dx: number, dy: number, dwidth: number, dheight: number): void
  }
}
