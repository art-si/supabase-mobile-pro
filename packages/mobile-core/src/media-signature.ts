/** Compare ASCII container markers without decoding the full file. */
export function mediaSignature(bytes: Uint8Array) {
  return (offset: number, value: string) => {
    if (offset < 0 || offset + value.length > bytes.length) return false
    for (let i = 0; i < value.length; i++) if (bytes[offset + i] !== value.charCodeAt(i)) return false
    return true
  }
}

export const uploadCancelled = () => Object.assign(new Error('UPLOAD_CANCELLED'), { code: 'UPLOAD_CANCELLED' })
