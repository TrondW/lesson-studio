/**
 * Lesson Studio · Isomorphic Domain Adapter Config Loader (load-config.js)
 *
 * Safe to import directly in browsers (zero top-level Node built-in imports).
 * Use `loadDomainConfigNode(configPath)` in Node CLIs, linters, and build scripts.
 */

export const DEFAULT_DOMAIN_CONFIG = Object.freeze({
  projectId: 'lesson-studio',
  displayName: 'Lesson Studio',
  domain: 'general',
  theme: 'editorial-monograph',
  designMdPath: './DESIGN.md',
  customThemeCss: '',
  storagePrefix: 'lesson.studio',
  assetBasePath: '/assets/lessons/',
  cdnOrigin: '',
  voice: Object.freeze({
    ttsModel: 'gemini-3.8-flash-tts',
    voiceId: '',
    pronunciationLexicon: Object.freeze({}),
  }),
  archives: Object.freeze({
    enabledProviders: Object.freeze([
      'artic',
      'cleveland',
      'getty',
      'rijks',
      'loc',
      'commons',
      'openverse',
      'nasa',
      'wellcome',
    ]),
    mediaTypes: Object.freeze(['Drawing', 'Diagram', 'Plate', 'Specimen', 'Map']),
    maxCurriculumReuse: 2,
  }),
  pedagogy: Object.freeze({
    knowledgeTypes: Object.freeze([
      'conceptual',
      'quantitative',
      'procedural',
      'diagnostic',
      'curatorial',
    ]),
    bindingThreads: Object.freeze([]),
    gradeWeights: Object.freeze({
      quiz: 40,
      homework: 20,
      activities: 40,
    }),
    aiPlacementBudget: Object.freeze({
      maxPerCourse: 5,
      courseLessonCount: 20,
    }),
  }),
  extensions: Object.freeze({
    slidePackModule: '',
    equationLawsModule: '',
    sandboxSolversModule: '',
    domainLintRulesModule: '',
    domainFactsDoc: '',
    specialistCriticsDir: '',
  }),
});

const VALID_THEMES = new Set([
  'editorial-monograph',
  'blueprint-technical',
  'clean-studio',
  'design-md',
  'custom',
]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Merge a partial domain configuration onto DEFAULT_DOMAIN_CONFIG, preserving nested defaults.
 */
export function mergeDomainConfig(partial = {}) {
  if (partial === null || partial === undefined) {
    return mergeDomainConfig({});
  }
  if (!isPlainObject(partial)) {
    throw new TypeError('mergeDomainConfig expects a plain configuration object.');
  }

  const theme = partial.theme ?? DEFAULT_DOMAIN_CONFIG.theme;
  if (!VALID_THEMES.has(theme)) {
    throw new Error(
      `Invalid domain.config theme "${theme}". Expected one of: ${[...VALID_THEMES].join(', ')}.`
    );
  }

  const voiceIn = isPlainObject(partial.voice) ? partial.voice : {};
  const archivesIn = isPlainObject(partial.archives) ? partial.archives : {};
  const pedagogyIn = isPlainObject(partial.pedagogy) ? partial.pedagogy : {};
  const extensionsIn = isPlainObject(partial.extensions) ? partial.extensions : {};

  return {
    projectId: String(partial.projectId ?? DEFAULT_DOMAIN_CONFIG.projectId),
    displayName: String(partial.displayName ?? DEFAULT_DOMAIN_CONFIG.displayName),
    domain: String(partial.domain ?? DEFAULT_DOMAIN_CONFIG.domain),
    theme,
    designMdPath: String(partial.designMdPath ?? DEFAULT_DOMAIN_CONFIG.designMdPath),
    customThemeCss: String(partial.customThemeCss ?? DEFAULT_DOMAIN_CONFIG.customThemeCss),
    storagePrefix: String(partial.storagePrefix ?? DEFAULT_DOMAIN_CONFIG.storagePrefix),
    assetBasePath: String(partial.assetBasePath ?? DEFAULT_DOMAIN_CONFIG.assetBasePath),
    cdnOrigin: String(partial.cdnOrigin ?? DEFAULT_DOMAIN_CONFIG.cdnOrigin),
    voice: {
      ttsModel: String(voiceIn.ttsModel ?? DEFAULT_DOMAIN_CONFIG.voice.ttsModel),
      voiceId: String(voiceIn.voiceId ?? DEFAULT_DOMAIN_CONFIG.voice.voiceId),
      pronunciationLexicon: {
        ...DEFAULT_DOMAIN_CONFIG.voice.pronunciationLexicon,
        ...(isPlainObject(voiceIn.pronunciationLexicon) ? voiceIn.pronunciationLexicon : {}),
      },
    },
    archives: {
      enabledProviders: Array.isArray(archivesIn.enabledProviders)
        ? [...archivesIn.enabledProviders]
        : [...DEFAULT_DOMAIN_CONFIG.archives.enabledProviders],
      mediaTypes: Array.isArray(archivesIn.mediaTypes)
        ? [...archivesIn.mediaTypes]
        : [...DEFAULT_DOMAIN_CONFIG.archives.mediaTypes],
      maxCurriculumReuse:
        typeof archivesIn.maxCurriculumReuse === 'number' && archivesIn.maxCurriculumReuse >= 1
          ? Math.floor(archivesIn.maxCurriculumReuse)
          : DEFAULT_DOMAIN_CONFIG.archives.maxCurriculumReuse,
    },
    pedagogy: {
      knowledgeTypes: Array.isArray(pedagogyIn.knowledgeTypes)
        ? [...pedagogyIn.knowledgeTypes]
        : [...DEFAULT_DOMAIN_CONFIG.pedagogy.knowledgeTypes],
      bindingThreads: Array.isArray(pedagogyIn.bindingThreads)
        ? pedagogyIn.bindingThreads.map((t) => ({ ...t }))
        : [...DEFAULT_DOMAIN_CONFIG.pedagogy.bindingThreads],
      gradeWeights: {
        ...DEFAULT_DOMAIN_CONFIG.pedagogy.gradeWeights,
        ...(isPlainObject(pedagogyIn.gradeWeights) ? pedagogyIn.gradeWeights : {}),
      },
      aiPlacementBudget: {
        ...DEFAULT_DOMAIN_CONFIG.pedagogy.aiPlacementBudget,
        ...(isPlainObject(pedagogyIn.aiPlacementBudget) ? pedagogyIn.aiPlacementBudget : {}),
      },
    },
    extensions: {
      ...DEFAULT_DOMAIN_CONFIG.extensions,
      ...extensionsIn,
    },
  };
}

/**
 * Resolve a namespaced browser storage key (`${storagePrefix}.${suffix}`).
 * Accepts either a merged config object or a raw storagePrefix string.
 */
export function resolveStorageKey(config, suffix) {
  const prefix = typeof config === 'string'
    ? config.trim()
    : String(config?.storagePrefix || DEFAULT_DOMAIN_CONFIG.storagePrefix).trim();
  const cleanSuffix = String(suffix ?? '').trim().replace(/^\.+/, '');
  if (!prefix) {
    throw new Error('resolveStorageKey requires a non-empty storagePrefix.');
  }
  if (!cleanSuffix) {
    return prefix;
  }
  return `${prefix}.${cleanSuffix}`;
}

/**
 * Node-only loader for `domain.config.json`.
 * Uses dynamic `node:fs` and `node:path` imports so browser bundles never fail to parse this module.
 * If `configPath` is omitted or does not exist and `allowMissing` is true, returns defaults cleanly.
 */
export async function loadDomainConfigNode(configPath, { allowMissing = false } = {}) {
  const [fs, path] = await Promise.all([
    import('node:fs'),
    import('node:path'),
  ]);

  if (!configPath) {
    return mergeDomainConfig({});
  }

  const resolved = path.resolve(configPath);
  if (!fs.existsSync(resolved)) {
    if (allowMissing) {
      return mergeDomainConfig({});
    }
    throw new Error(`Domain config file not found: ${resolved}`);
  }

  const raw = fs.readFileSync(resolved, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in domain config (${resolved}): ${err.message}`);
  }

  const merged = mergeDomainConfig(parsed);
  return {
    ...merged,
    _meta: {
      configPath: resolved,
      configDir: path.dirname(resolved),
    },
  };
}
