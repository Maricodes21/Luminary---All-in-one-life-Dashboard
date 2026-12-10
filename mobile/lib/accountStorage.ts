import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StateStorage } from 'zustand/middleware';

type AccountStore = {
  reset: () => void;
  hydrate: () => void | Promise<void>;
};

let activeOwner: string | null = null;
let transition = Promise.resolve();

/** Old unscoped keys stay on disk for recovery. They have no trustworthy owner. */
export const accountStorage: StateStorage = {
  getItem: (name) => activeOwner ? AsyncStorage.getItem(keyFor(name, activeOwner)) : null,
  setItem: (name, value) => {
    if (activeOwner) return AsyncStorage.setItem(keyFor(name, activeOwner), value);
  },
  removeItem: (name) => {
    if (activeOwner) return AsyncStorage.removeItem(keyFor(name, activeOwner));
  },
};

function keyFor(name: string, owner: string) {
  return `${name}.owner.${encodeURIComponent(owner)}`;
}

export function switchAccountStorage(owner: string | null, stores: AccountStore[]) {
  const switched = transition.then(async () => {
    if (activeOwner === owner) return;
    // Reset in memory with storage disabled, leaving previous owners' records intact.
    activeOwner = null;
    stores.forEach((store) => store.reset());
    activeOwner = owner;
    if (owner) {
      await Promise.all(stores.map((store) => store.hydrate()));
    }
  });
  transition = switched.catch(() => {});
  return switched;
}
