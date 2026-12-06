/** Genera la miniatura de portada a partir de la primera página. */

const COVER_WIDTH = 300
const COVER_QUALITY = 0.8

interface Decoded {
  source: CanvasImageSource
  width: number
  height: number
  release(): void
}

async function decode(blob: Blob): Promise<Decoded> {
  if ('createImageBitmap' in globalThis) {
    try {
      const bitmap = await createImageBitmap(blob)
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }
    } catch {
      /* probar con <img> */
    }
  }
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => {} }
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function encode(canvas: OffscreenCanvas | HTMLCanvasElement, type: string): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality: COVER_QUALITY })
  return new Promise((resolve) => canvas.toBlob(resolve, type, COVER_QUALITY))
}

export async function makeCover(page: Blob): Promise<Blob> {
  const decoded = await decode(page)
  try {
    if (!decoded.width || !decoded.height) throw new Error('Imagen vacía')
    const scale = Math.min(1, COVER_WIDTH / decoded.width)
    const width = Math.max(1, Math.round(decoded.width * scale))
    const height = Math.max(1, Math.round(decoded.height * scale))
    let canvas: OffscreenCanvas | HTMLCanvasElement
    if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(width, height)
    } else {
      canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
    }
    const context = canvas.getContext('2d') as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null
    if (!context) throw new Error('Canvas no disponible')
    context.imageSmoothingQuality = 'high'
    context.drawImage(decoded.source, 0, 0, width, height)
    // Si el navegador no sabe codificar WebP devuelve PNG: en ese caso, JPEG.
    let cover = await encode(canvas, 'image/webp')
    if (!cover || cover.type !== 'image/webp') cover = await encode(canvas, 'image/jpeg')
    if (!cover) throw new Error('No se pudo codificar la portada')
    return cover
  } finally {
    decoded.release()
  }
}
