// First-party PWA storage. A non-exportable key avoids storing plaintext tokens.
// This protects data at rest, not against malicious scripts running on our origin.
type RecordValue = { key: CryptoKey; iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };
const table = 'sessions';
function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('luminary.spotify.v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(table);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openStore();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(table, mode);
      const request = run(tx.objectStore(table));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function setSpotifyTokenValue(ownerKey: string, value: string) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(ownerKey) },
    key, new TextEncoder().encode(value));
  await transact('readwrite', (store) => store.put({ key, iv, ciphertext }, ownerKey));
}

export async function getSpotifyTokenValue(ownerKey: string) {
  const value = await transact<RecordValue | undefined>('readonly', (store) => store.get(ownerKey));
  if (!value) return null;
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: value.iv, additionalData: new TextEncoder().encode(ownerKey) },
    value.key, value.ciphertext);
  return new TextDecoder().decode(plain);
}

export async function deleteSpotifyTokenValue(ownerKey: string) {
  await transact('readwrite', (store) => store.delete(ownerKey));
}
