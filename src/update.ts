/** Something a reload would lose: an open form, typed text, or an offer to undo. */
const busy = () => !!document.querySelector('dialog, .undo button') ||
  [...document.querySelectorAll<HTMLInputElement>('input:not([type=checkbox], [type=file])')].some((i) => i.value)

/**
 * An app on the Home Screen stays in memory for days, so it never starts again to find a new version.
 * This looks for one each time the app is opened, and loads it as soon as nothing would be lost.
 */
export function keepUpdated() {
  const worker = navigator.serviceWorker
  if (!worker) return
  // On the very first visit a worker takes over too, but the page is already the newest.
  let running = !!worker.controller, ready = false
  const load = () => { if (ready && !busy()) location.reload() }
  worker.addEventListener('controllerchange', () => {
    ready = running
    running = true
    load()
  })
  addEventListener('hashchange', load)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    load()
    // Fails without internet; the next opening tries again.
    worker.getRegistration().then((r) => r?.update()).catch(() => {})
  })
}
