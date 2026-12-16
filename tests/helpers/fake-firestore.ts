/* eslint-disable @typescript-eslint/no-explicit-any -- a loose test double for Firestore refs */
/* A tiny in-memory Firestore stand-in for unit tests: documents by path, transactions applied
   atomically at the end (or discarded on throw), FieldValue.serverTimestamp() stored as-is. */

type Data = Record<string, unknown>

export function fakeFirestore(initial: Record<string, Data> = {}) {
  const store = new Map<string, Data>(Object.entries(initial))
  let auto = 0

  const snap = (path: string) => {
    const data = store.get(path)
    return { id: path.split('/').pop()!, exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined), ref: docRef(path) }
  }

  function docRef(path: string): any {
    return {
      id: path.split('/').pop()!,
      path,
      get: async () => snap(path),
      collection: (name: string) => collectionRef(`${path}/${name}`),
    }
  }

  function collectionRef(path: string): any {
    const children = () => [...store.keys()].filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/'))
    return {
      doc: (id?: string) => docRef(`${path}/${id ?? `auto${++auto}`}`),
      get: async () => ({ docs: children().map(snap) }),
      listDocuments: async () => children().map(docRef),
      where: () => collectionRef(path),
    }
  }

  const merge = (a: Data | undefined, b: Data) => ({ ...(a ?? {}), ...b })

  const db = {
    store,
    doc: docRef,
    collection: collectionRef,
    getAll: async (...refs: any[]) => refs.map((r) => snap(r.path)),
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const writes: (() => void)[] = []
      const tx = {
        get: async (ref: any) => snap(ref.path),
        set: (ref: any, data: Data, opts?: { merge?: boolean }) => writes.push(() => store.set(ref.path, opts?.merge ? merge(store.get(ref.path), data) : data)),
        create: (ref: any, data: Data) =>
          writes.push(() => {
            if (store.has(ref.path)) throw new Error(`already exists: ${ref.path}`)
            store.set(ref.path, data)
          }),
        update: (ref: any, data: Data) => writes.push(() => store.set(ref.path, merge(store.get(ref.path), data))),
        delete: (ref: any) => writes.push(() => store.delete(ref.path)),
      }
      const result = await fn(tx)
      for (const w of writes) w()
      return result
    },
  }
  return db
}
