import { LOGO_MAX_LENGTH } from '../shared/imports'

/** Reduz a imagem escolhida para caber embaixo do card e no banco. */
export async function readLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    // SVG sem tamanho próprio chega como 0×0
    const width = image.naturalWidth || 240
    const height = image.naturalHeight || 96
    for (let box = 240; box >= 60; box /= 2) {
      const scale = Math.min(1, box / width, (box * 0.4) / height)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/png')
      if (data.length <= LOGO_MAX_LENGTH) return data
    }
    throw new Error()
  } catch {
    throw new Error('Não foi possível usar essa imagem. Escolha um PNG ou JPG.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
