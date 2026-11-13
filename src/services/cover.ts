/** Genera la miniatura de portada a partir de la primera página. */

const COVER_WIDTH = 300

interface Decoded {
  source: CanvasImageSource
  width: number
  height: number
  release(): void
}

async function decode(blob: Blob): Promise<Decoded> {
  if ('createImageBitmap' in globalThis) {
    try {
      const bmp = await createImageBitmap(blob)
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() }
    } catch {
      /* probar con <img> */
    }
  }
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => {} }
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function encode(canvas: OffscreenCanvas | HTMLCanvasElement, type: string): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality: 0.8 })
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.8))
}

export async function makeCover(page: Blob): Promise<Blob> {
  const img = await decode(page)
  try {
    if (!img.width || !img.height) throw new Error('Imagen vacía')
    const scale = Math.min(1, COVER_WIDTH / img.width)
    const w = Math.max(1, Math.round(img.width * scale))
    const h = Math.max(1, Math.round(img.height * scale))
    let canvas: OffscreenCanvas | HTMLCanvasElement
    if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(w, h)
    } else {
      canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
    }
    const ctx = canvas.getContext('2d') as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null
    if (!ctx) throw new Error('Canvas no disponible')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img.source, 0, 0, w, h)
    // Si el navegador no sabe codificar WebP devuelve PNG: en ese caso, JPEG.
    let out = await encode(canvas, 'image/webp')
    if (!out || out.type !== 'image/webp') out = await encode(canvas, 'image/jpeg')
    if (!out) throw new Error('No se pudo codificar la portada')
    return out
  } finally {
    img.release()
  }
}
