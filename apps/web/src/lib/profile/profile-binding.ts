const STORAGE_KEY = 'aptum_profile';

let boundProfileId: number | null = null;
let loaded = false;
let generation = 0;

function parseId(raw: string | null): number | null {
  if (raw === null || !/^[1-9][0-9]{0,9}$/.test(raw)) return null;
  return Number(raw);
}

export function getBoundProfile(): number | null {
  if (!loaded && typeof window !== 'undefined') {
    loaded = true;
    try {
      boundProfileId = parseId(window.sessionStorage.getItem(STORAGE_KEY));
    } catch {
      boundProfileId = null;
    }
  }
  return boundProfileId;
}

function store(id: number | null): void {
  boundProfileId = id;
  loaded = true;
  try {
    if (id === null) window.sessionStorage.removeItem(STORAGE_KEY);
    else window.sessionStorage.setItem(STORAGE_KEY, String(id));
  } catch (error) {
    console.error('[profile] could not remember the profile of this tab', error);
  }
}

export function getProfileGeneration(): number {
  return generation;
}

export function bindProfile(id: number): void {
  generation++;
  store(id);
}

export function resetProfileBinding(): void {
  generation++;
  store(null);
}

export function pinProfile(id: number, requestGeneration: number): void {
  if (requestGeneration === generation && getBoundProfile() === null) store(id);
}
