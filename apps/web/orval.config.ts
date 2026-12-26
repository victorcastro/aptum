import { defineConfig } from 'orval';

const input = { target: './openapi.json' };

const operationName = (operation: { summary?: string; operationId?: string }) => {
  const words = (operation.summary ?? operation.operationId ?? 'operation')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  return words
    .map((word, index) =>
      index === 0 ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1).toLowerCase()
    )
    .join('');
};

const operations = {
  list_languages_cvs_current_languages_get: { operationName: () => 'listMyLanguages' },
  update_skill_skills__skill_id__patch: { operationName: () => 'updateCatalogSkill' }
};

export default defineConfig({
  aptum: {
    input,
    output: {
      mode: 'tags-split',
      target: 'src/lib/api/generated/endpoints',
      schemas: 'src/lib/api/generated/models',
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      override: {
        operationName,
        operations,
        mutator: { path: 'src/lib/api/fetcher.ts', name: 'apiFetch' },
        fetch: { includeHttpResponseReturnType: false }
      }
    }
  },
  aptumZod: {
    input,
    output: {
      mode: 'tags-split',
      target: 'src/lib/api/generated/zod',
      client: 'zod',
      fileExtension: '.zod.ts',
      clean: true,
      override: { operationName, operations }
    }
  }
});
