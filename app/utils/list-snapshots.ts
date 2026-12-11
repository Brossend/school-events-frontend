export interface ListSnapshots<T> {
  get(key: string): T | undefined
  set(key: string, value: T): void
  clear(): void
}

// Keep a small, short-lived cache for back navigation in the active session.
export function createListSnapshots(ttl = 30_000, limit = 24) {
  const entries = new Map<string, { name: string; value: unknown; expires: number }>()

  function list<T>(name: string): ListSnapshots<T> {
    const keyFor = (key: string) => JSON.stringify([name, key])
    return {
      get(key) {
        const id = keyFor(key), entry = entries.get(id)
        if (!entry || entry.expires <= Date.now()) {
          entries.delete(id)
          return undefined
        }
        entries.delete(id)
        entries.set(id, entry)
        return entry.value as T
      },
      set(key, value) {
        const id = keyFor(key)
        entries.delete(id)
        entries.set(id, { name, value, expires: Date.now() + ttl })
        if (entries.size > limit) entries.delete(entries.keys().next().value!)
      },
      clear() {
        for (const [id, entry] of entries) if (entry.name === name) entries.delete(id)
      },
    }
  }

  return { list, clear: () => entries.clear() }
}
