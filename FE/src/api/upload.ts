import { API_MODE, learningService } from './service'
import type { Upload } from './types'

export async function sendUpload(upload: Upload, file?: File) {
  if (API_MODE === 'http') {
    if (!file) throw new Error('Vui lòng chọn lại tệp.')
    const response = await fetch(upload.putUrl, {
      method: 'PUT',
      credentials: 'omit',
      headers: { 'Content-Type': upload.contentType },
      body: file,
    })
    if (!response.ok) throw new Error(`Tải tệp thất bại (HTTP ${response.status})`)
  }
  return learningService.finishUpload(upload.id)
}
