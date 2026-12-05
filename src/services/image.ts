import { t } from '@/i18n'

// --- Client-side avatar compression & square center-crop to base64 (< 1 MB) ---

const DEFAULT_MAX_BYTES = 950 * 1024 // Strictly under 1 MB (including data URI header)
const DIMENSION_STEPS = [512, 384, 256, 192]
const QUALITY_STEPS = [0.85, 0.72, 0.6, 0.48, 0.36]

const loadImageFromFile = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(t('errors.imageReadFailed')))
    }
    img.src = url
  })

const renderSquareJpeg = (img: HTMLImageElement, targetSize: number, quality: number): string => {
  const srcW = img.naturalWidth || img.width
  const srcH = img.naturalHeight || img.height
  const side = Math.min(srcW, srcH)
  const sx = Math.floor((srcW - side) / 2)
  const sy = Math.floor((srcH - side) / 2)
  const outSize = Math.min(targetSize, side)

  const canvas = document.createElement('canvas')
  canvas.width = outSize
  canvas.height = outSize
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error(t('errors.imageCanvasUnsupported'))
  }

  // Dark slate backdrop so transparent PNGs blend cleanly with dark UI
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, outSize, outSize)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize)

  return canvas.toDataURL('image/jpeg', quality)
}

/**
 * Center-crops an image file into a crisp square avatar and compresses it
 * into a JPEG base64 data URI guaranteed to be smaller than `maxBytes` (< 1 MB).
 */
export const compressAvatarToBase64 = async (
  file: File,
  maxBytes: number = DEFAULT_MAX_BYTES,
): Promise<string> => {
  if (!file.type.startsWith('image/')) {
    throw new Error(t('errors.imageInvalidType'))
  }

  const img = await loadImageFromFile(file)

  for (const dim of DIMENSION_STEPS) {
    for (const quality of QUALITY_STEPS) {
      const dataUrl = renderSquareJpeg(img, dim, quality)
      const byteLength = new TextEncoder().encode(dataUrl).length
      if (byteLength <= maxBytes) {
        return dataUrl
      }
    }
  }

  throw new Error(t('errors.imageTooLarge'))
}
