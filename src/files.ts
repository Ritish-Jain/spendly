import { exportBackup } from './db'
import { today } from './lib'

export function download(file: File) {
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const saveBackup = async () =>
  download(new File([await exportBackup()], `spendly-backup-${today()}.json`, { type: 'application/json' }))

/** Opens the phone's share sheet where there is one, and downloads otherwise. */
export async function shareOrDownload(files: File[]) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try {
      return await navigator.share({ files })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  files.forEach(download)
}
