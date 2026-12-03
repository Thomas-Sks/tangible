/** Register the service worker emitted by `offlinePlugin` (production builds only). Returns false when unsupported. */
export async function registerOffline(url = "./sw.js"): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return false
  try {
    await navigator.serviceWorker.register(url)
    return true
  } catch {
    return false
  }
}
