/* eslint-disable @typescript-eslint/no-explicit-any -- a loose test double for Firestore refs */
/* A tiny in-memory Firestore stand-in for unit tests: documents by path, transactions applied
   atomically at the end (or discarded on throw), FieldValue.serverTimestamp() stored as-is. */

type Data = Record<string, unknown>

/** Copies plain objects and arrays; keeps class instances (Timestamps, FieldValues) as they are,
 *  like real Firestore reads do. */
function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T
  }
  return v
}

export function fakeFirestore(initial: Record<string, Data> = {}) {
  const store = new Map<string, Data>(Object.entries(initial))
  let auto = 0

  const snap = (path: string) => {
    const data = store.get(path)
    return { id: path.split('/').pop()!, exists: data !== undefined, data: () => (data ? clone(data) : undefined), ref: docRef(path) }
  }

  function docRef(path: string): any {
    return {
      id: path.split('/').pop()!,
      path,
      get: async () => snap(path),
      create: async (data: Data) => {
        if (store.has(path)) throw new Error(`ALREADY_EXISTS: ${path}`)
        store.set(path, data)
      },
      set: async (data: Data) => {
        store.set(path, data)
      },
      update: async (data: Data) => {
        if (!store.has(path)) throw new Error(`NOT_FOUND: ${path}`)
        store.set(path, { ...store.get(path)!, ...data })
      },
      collection: (name: string) => collectionRef(`${path}/${name}`),
    }
  }

  type Filter = (d: Data) => boolean
  function collectionRef(path: string, filters: Filter[] = []): any {
    const children = () =>
      [...store.keys()].filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/') && filters.every((f) => f(store.get(k)!)))
    return {
      doc: (id?: string) => docRef(`${path}/${id ?? `auto${++auto}`}`),
      get: async () => ({ docs: children().map(snap), size: children().length }),
      listDocuments: async () => children().map(docRef),
      // Supports the operators the app uses; anything else matches everything.
      where: (field: string, op: string, value: unknown) =>
        collectionRef(path, [
          ...filters,
          (d: Data) => (op === '==' ? d[field] === value : op === '>' ? (d[field] as number) > (value as number) : true),
        ]),
      limit: () => collectionRef(path, filters),
      select: () => collectionRef(path, filters),
      count: () => ({ get: async () => ({ data: () => ({ count: children().length }) }) }),
    }
  }

  const merge = (a: Data | undefined, b: Data) => ({ ...(a ?? {}), ...b })

  const db = {
    store,
    doc: docRef,
    collection: collectionRef,
    // The last argument may be read options ({ fieldMask }), as in real Firestore.
    getAll: async (...refs: any[]) => refs.filter((r) => typeof r?.path === "string").map((r) => snap(r.path)),
    batch: () => {
      const writes: (() => void)[] = []
      return {
        set: (ref: any, data: Data) => writes.push(() => store.set(ref.path, data)),
        create: (ref: any, data: Data) => writes.push(() => store.set(ref.path, data)),
        update: (ref: any, data: Data) => writes.push(() => store.set(ref.path, merge(store.get(ref.path), data))),
        delete: (ref: any) => writes.push(() => store.delete(ref.path)),
        commit: async () => writes.forEach((w) => w()),
      }
    },
    bulkWriter: () => ({ delete: async (ref: any) => store.delete(ref.path), close: async () => {} }),
    recursiveDelete: async (ref: any) => {
      for (const k of [...store.keys()]) if (k === ref.path || k.startsWith(`${ref.path}/`)) store.delete(k)
    },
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
