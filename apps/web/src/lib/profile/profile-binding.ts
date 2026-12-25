import { cvIdFromPath, parseCvId } from './paths';

const STORAGE_KEY = 'aptum_profile';

let boundProfileId: string | null = null;
let loaded = false;
let generation = 0;

export function getBoundProfile(): string | null {
  if (!loaded && typeof window !== 'undefined') {
    const inAddress = cvIdFromPath(window.location.pathname);
    if (inAddress !== null) {
      store(inAddress);
      return inAddress;
    }
    loaded = true;
    try {
      boundProfileId = parseCvId(window.sessionStorage.getItem(STORAGE_KEY));
    } catch {
      boundProfileId = null;
    }
  }
  return boundProfileId;
}

function store(id: string | null): void {
  boundProfileId = id;
  loaded = true;
  try {
    if (id === null) window.sessionStorage.removeItem(STORAGE_KEY);
    else window.sessionStorage.setItem(STORAGE_KEY, id);
  } catch (error) {
    console.error('[profile] could not remember the profile of this tab', error);
  }
}

export function getProfileGeneration(): number {
  return generation;
}

export function bindProfile(id: string): void {
  generation++;
  store(id);
}

export function resetProfileBinding(): void {
  generation++;
  store(null);
}

export function pinProfile(id: string, requestGeneration: number): void {
  if (requestGeneration === generation && getBoundProfile() === null) store(id);
}
