let boundAccountId: number | null = null;

export function getBoundAccount(): number | null {
  return boundAccountId;
}

export function bindAccount(id: number): void {
  boundAccountId = id;
}

export function resetAccountBinding(): void {
  boundAccountId = null;
}
