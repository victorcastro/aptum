import { readdirSync } from 'node:fs';

const FEATURE_LAYERS = [
  ['auth', 'countries', 'ai-settings', 'ats', 'cv-export', 'system', 'unavailable'],
  ['ai-writing'],
  ['cvs', 'roles', 'settings', 'setup', 'updates'],
  [
    'admin',
    'certifications',
    'companies',
    'cv-import',
    'cv-review',
    'educations',
    'languages',
    'projects',
    'skills'
  ],
  ['backup', 'catalog', 'experiences'],
  ['cv-start'],
  ['cv-editor']
];

const layered = FEATURE_LAYERS.flat().toSorted();
const existing = readdirSync(new URL('src/features', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .toSorted();

if (layered.join() !== existing.join()) {
  throw new Error('FEATURE_LAYERS must name every folder of src/features exactly once');
}

const featurePath = (names) => `^src/features/(${names.join('|')})/`;
const TESTS = '\\.test\\.tsx?$';
const TEST_FOLDERS = ['^src/test/', '^src/features/[^/]+/test/'];

const featureLayerRules = FEATURE_LAYERS.map((layer, index) => ({
  name: `feature-layer-${index + 1}`,
  comment: 'A feature imports only from features in the layers before its own.',
  severity: 'error',
  from: { path: featurePath(layer) },
  to: {
    path: featurePath(FEATURE_LAYERS.slice(index).flat()),
    pathNot: '^src/features/$1/'
  }
}));

const config = {
  forbidden: [
    ...featureLayerRules,
    {
      name: 'no-circles-through-features',
      comment:
        'No import chain leaves a feature file and comes back to it, even through shared code.',
      severity: 'error',
      from: { path: '^src/features/' },
      to: { circular: true }
    },
    {
      name: 'app-is-the-top',
      comment: 'Only src/app imports from src/app.',
      severity: 'error',
      from: { pathNot: '^src/app/' },
      to: { path: '^src/app/' }
    },
    {
      name: 'shared-code-knows-no-features',
      comment: 'src/lib and src/components/ui do not import features.',
      severity: 'error',
      from: { path: '^src/(lib|components/ui)/' },
      to: { path: '^src/features/' }
    },
    {
      name: 'only-tests-import-test-code',
      comment: 'src/test and the test folder of each feature are only for tests.',
      severity: 'error',
      from: { path: '^src/', pathNot: [TESTS, ...TEST_FOLDERS] },
      to: { path: TEST_FOLDERS }
    },
    {
      name: 'imports-resolve',
      comment: 'An import that cannot be resolved would escape the other rules.',
      severity: 'error',
      from: { path: '^src/' },
      to: { couldNotResolve: true }
    }
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types']
    }
  }
};

export default config;
