/** Pairing relay URL. Set VITE_SIGNALING_URL at build time (the AWS deploy does); local dev uses the local relay. */
export const SIGNALING_URL: string = (import.meta.env.VITE_SIGNALING_URL as string | undefined) ?? `ws://${location.hostname}:8787`
