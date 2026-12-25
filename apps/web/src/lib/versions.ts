const PUBLIC_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  const index = left.findIndex((part, position) => part !== right[position]);
  return index === -1 ? 0 : left[index] - right[index];
}

export function highestVersion(tags: readonly string[]): string | null {
  return (
    tags
      .filter((tag) => PUBLIC_VERSION.test(tag))
      .toSorted(compareVersions)
      .at(-1) ?? null
  );
}

export function isNewerVersion(candidate: string, installed: string): boolean {
  return (
    PUBLIC_VERSION.test(candidate) &&
    PUBLIC_VERSION.test(installed) &&
    compareVersions(candidate, installed) > 0
  );
}
