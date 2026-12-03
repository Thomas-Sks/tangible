/** Output port (optional): persist the registry. The payload is the raw registry JSON. */
export interface RegistryStore {
  load(): Promise<unknown | null>
  save(registry: unknown): Promise<void>
}
