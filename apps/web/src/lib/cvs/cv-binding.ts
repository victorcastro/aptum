import { cvIdFromPath, parseCvId } from './paths';

const STORAGE_KEY = 'aptum_cv';

let boundCvId: string | null = null;
let loaded = false;
let generation = 0;

export function getBoundCv(): string | null {
  if (!loaded && typeof window !== 'undefined') {
    const inAddress = cvIdFromPath(window.location.pathname);
    if (inAddress !== null) {
      store(inAddress);
      return inAddress;
    }
    loaded = true;
    try {
      boundCvId = parseCvId(window.sessionStorage.getItem(STORAGE_KEY));
    } catch {
      boundCvId = null;
    }
  }
  return boundCvId;
}

function store(id: string | null): void {
  boundCvId = id;
  loaded = true;
  try {
    if (id === null) window.sessionStorage.removeItem(STORAGE_KEY);
    else window.sessionStorage.setItem(STORAGE_KEY, id);
  } catch (error) {
    console.error('[cvs] could not remember the CV of this tab', error);
  }
}

export function getCvGeneration(): number {
  return generation;
}

export function bindCv(id: string): void {
  generation++;
  store(id);
}

export function resetCvBinding(): void {
  generation++;
  store(null);
}

export function pinCv(id: string, requestGeneration: number): void {
  if (requestGeneration === generation && getBoundCv() === null) store(id);
}
