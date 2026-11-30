import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_DESIGN_TOKENS,
  compileDesignMd,
  contrastRatio,
  generateThemeCss,
  parseDesignMd,
  validateDesignTokens,
} from '../packages/themes/compile-design-md.mjs';

import {
  DEFAULT_DOMAIN_CONFIG,
  loadDomainConfigNode,
  mergeDomainConfig,
  resolveStorageKey,
} from '../packages/domain-adapter/load-config.js';

import domainRulesExample from '../packages/domain-adapter/domain-rules.example.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('compile-design-md.mjs', () => {
  it('parses root DESIGN.md, passes WCAG AA contrast validation, and compiles into temp dir', () => {
    const designMdPath = path.join(ROOT, 'DESIGN.md');
    const markdown = fs.readFileSync(designMdPath, 'utf8');

    const tokens = parseDesignMd(markdown);
    assert.equal(tokens.themeName, 'editorial-monograph');
    assert.equal(tokens.typography.minFontPx, 12);
    assert.equal(tokens.geometry.allowPills, false);
    assert.equal(tokens.layout.stageAspect, '16 / 9');

    const validation = validateDesignTokens(tokens);
    assert.equal(validation.valid, true, `Expected root DESIGN.md to pass validation, got errors: ${JSON.stringify(validation.errors)}`);
    assert.ok(validation.checks.length >= 30, 'Expected comprehensive WCAG contrast check matrix');
    assert.ok(validation.checks.every((c) => c.pass), 'Every contrast pair should pass');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-studio-design-'));
    try {
      const outCss = path.join(tmpDir, 'theme.generated.css');
      const outContract = path.join(tmpDir, 'design-contract.json');

      // Verify --check does not write files
      const dryRun = compileDesignMd({
        inputPath: designMdPath,
        outCssPath: outCss,
        outContractPath: outContract,
        check: true,
      });
      assert.equal(dryRun.valid, true);
      assert.equal(fs.existsSync(outCss), false);
      assert.equal(fs.existsSync(outContract), false);

      // Verify actual write
      const built = compileDesignMd({
        inputPath: designMdPath,
        outCssPath: outCss,
        outContractPath: outContract,
        check: false,
      });
      assert.equal(built.valid, true);
      assert.equal(fs.existsSync(outCss), true);
      assert.equal(fs.existsSync(outContract), true);

      const css = fs.readFileSync(outCss, 'utf8');
      assert.match(css, /@layer ls\.tokens, ls\.base, ls\.player, ls\.kit, ls\.theme;/);
      assert.match(css, /@layer ls\.theme\s*\{/);
      assert.match(css, /--ls-surface-paper:\s*#F6F6F3;/);
      assert.match(css, /--ls-min-font-px:\s*12px;/);

      const contract = JSON.parse(fs.readFileSync(outContract, 'utf8'));
      assert.equal(contract.themeName, 'editorial-monograph');
      assert.equal(contract.contrastReport.valid, true);
      assert.ok(contract.contrastReport.minObservedBodyRatio >= 4.5);
      assert.ok(contract.contrastReport.minObservedAccentRatio >= 3.0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('merges partial custom DESIGN.md cleanly onto defaults and overrides --ls-* tokens', () => {
    const partialMd = [
      '# Custom Acoustics Theme',
      '',
      '```json design-tokens',
      JSON.stringify({
        themeName: 'acoustics-slate',
        version: '2.1.0',
        surfaces: {
          paper: '#F4F6F8',
        },
        accents: {
          primary: '#0F5C7A',
          highlight: '#F0B44C',
        },
        typography: {
          minFontPx: 13,
        },
      }, null, 2),
      '```',
    ].join('\n');

    const merged = parseDesignMd(partialMd);
    assert.equal(merged.themeName, 'acoustics-slate');
    assert.equal(merged.version, '2.1.0');
    assert.equal(merged.surfaces.paper, '#F4F6F8');
    // Untouched tokens inherit from defaults
    assert.equal(merged.surfaces.stage, DEFAULT_DESIGN_TOKENS.surfaces.stage);
    assert.equal(merged.ink.paper, DEFAULT_DESIGN_TOKENS.ink.paper);
    assert.equal(merged.accents.primary, '#0F5C7A');
    assert.equal(merged.typography.minFontPx, 13);
    assert.equal(merged.typography.body, DEFAULT_DESIGN_TOKENS.typography.body);

    const validation = validateDesignTokens(merged);
    assert.equal(validation.valid, true, `Unexpected validation errors: ${JSON.stringify(validation.errors)}`);

    const css = generateThemeCss(merged);
    assert.match(css, /--ls-surface-paper:\s*#F4F6F8;/);
    assert.match(css, /--ls-accent-primary:\s*#0F5C7A;/);
    assert.match(css, /--ls-accent-highlight:\s*#F0B44C;/);
    assert.match(css, /--ls-min-font-px:\s*13px;/);
  });

  it('fails validation with actionable contrast ratio diagnostics on low-contrast ink/surface pairs', () => {
    const lowContrastTokens = {
      surfaces: {
        paper: '#F6F6F3',
      },
      ink: {
        paper: '#B8B8B2', // ~1.8:1 on #F6F6F3 — fails 4.5:1
      },
      accents: {
        primary: '#D9C9C9', // ~1.4:1 on #F6F6F3 — fails 3.0:1
      },
    };

    const ratio = contrastRatio('#B8B8B2', '#F6F6F3');
    assert.ok(ratio < 4.5, `Expected low contrast ratio, got ${ratio}`);

    const validation = validateDesignTokens(lowContrastTokens);
    assert.equal(validation.valid, false);

    const bodyErr = validation.errors.find(
      (e) => e.code === 'CONTRAST_FAIL' && e.pair === 'ink.paper/surfaces.paper'
    );
    assert.ok(bodyErr, 'Expected CONTRAST_FAIL for ink.paper/surfaces.paper');
    assert.equal(bodyErr.minRatio, 4.5);
    assert.ok(bodyErr.ratio < 4.5);
    assert.match(bodyErr.message, /WCAG AA contrast failure/i);
    assert.match(bodyErr.message, /:1 < required 4\.5:1/);

    const accentErr = validation.errors.find(
      (e) => e.code === 'CONTRAST_FAIL' && e.pair === 'accents.primary/surfaces.paper'
    );
    assert.ok(accentErr, 'Expected CONTRAST_FAIL for accents.primary/surfaces.paper');
    assert.equal(accentErr.minRatio, 3.0);
    assert.match(accentErr.message, /:1 < required 3\.0:1/);
  });

  it('fails validation when typography.minFontPx < 12', () => {
    const validation = validateDesignTokens({
      typography: {
        minFontPx: 10,
      },
    });
    assert.equal(validation.valid, false);
    const fontErr = validation.errors.find((e) => e.code === 'MIN_FONT_FLOOR');
    assert.ok(fontErr, 'Expected MIN_FONT_FLOOR error when minFontPx is 10');
    assert.match(fontErr.message, />= 12/);
  });
});

describe('domain-adapter load-config.js & companion artifacts', () => {
  it('merges partial config cleanly onto DEFAULT_DOMAIN_CONFIG and resolves storage keys', () => {
    const merged = mergeDomainConfig({
      projectId: 'solar-arch',
      displayName: 'Solar Architecture Studio',
      domain: 'architecture',
      theme: 'design-md',
      storagePrefix: 'solar.arch',
      pedagogy: {
        gradeWeights: { quiz: 50 },
      },
    });

    assert.equal(merged.projectId, 'solar-arch');
    assert.equal(merged.theme, 'design-md');
    assert.equal(merged.designMdPath, DEFAULT_DOMAIN_CONFIG.designMdPath);
    assert.equal(merged.assetBasePath, DEFAULT_DOMAIN_CONFIG.assetBasePath);
    assert.equal(merged.pedagogy.gradeWeights.quiz, 50);
    assert.equal(merged.pedagogy.gradeWeights.homework, 20);
    assert.equal(merged.pedagogy.gradeWeights.activities, 40);

    assert.equal(resolveStorageKey(merged, 'progress.v1'), 'solar.arch.progress.v1');
    assert.equal(resolveStorageKey(merged, '.quiz.state'), 'solar.arch.quiz.state');
    assert.equal(resolveStorageKey('custom.ns', 'notes'), 'custom.ns.notes');

    assert.throws(
      () => mergeDomainConfig({ theme: 'nonexistent-theme' }),
      /Invalid domain\.config theme/
    );
  });

  it('loads domain.config.example.json via loadDomainConfigNode and verifies example lint rules & spec schema', async () => {
    const examplePath = path.join(ROOT, 'packages/domain-adapter/domain.config.example.json');
    const loaded = await loadDomainConfigNode(examplePath);

    assert.equal(loaded.projectId, 'acoustics-lab');
    assert.equal(loaded.theme, 'design-md');
    assert.equal(loaded.designMdPath, './DESIGN.md');
    assert.equal(loaded.storagePrefix, 'acoustics.lab');
    assert.equal(loaded.voice.pronunciationLexicon.Hz, 'hertz');
    assert.equal(loaded._meta.configPath, examplePath);

    // Verify allowMissing fallback
    const fallback = await loadDomainConfigNode(path.join(ROOT, 'does-not-exist.config.json'), {
      allowMissing: true,
    });
    assert.equal(fallback.projectId, DEFAULT_DOMAIN_CONFIG.projectId);

    // Verify example lint hooks
    assert.ok(Array.isArray(domainRulesExample.specRules) && domainRulesExample.specRules.length > 0);
    assert.ok(Array.isArray(domainRulesExample.quizRules) && domainRulesExample.quizRules.length > 0);
    assert.ok(Array.isArray(domainRulesExample.designRules) && domainRulesExample.designRules.length > 0);

    const specFindings = domainRulesExample.specRules[0].check({
      deck: { slides: [{ id: 's1', heading: 'Wave at 440 hz', body: [] }] },
    });
    assert.equal(specFindings.length, 1);
    assert.equal(specFindings[0].code, 'ACOUSTICS-SI-UNIT-CASE');

    // Verify docs/spec.schema.json parses cleanly and defines 19 core types + LS-I1..LS-I9 + 5 homework engines
    const specSchema = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'docs/spec.schema.json'), 'utf8')
    );
    assert.equal(specSchema.$schema, 'https://json-schema.org/draft/2020-12/schema');
    assert.equal(specSchema.$defs.coreSlideType.enum.length, 19);
    assert.equal(specSchema.$defs.interactiveLabSlideType.enum.length, 10);
    assert.equal(specSchema.$defs.homeworkTask.properties.type.anyOf[0].enum.length, 5);
    assert.equal(specSchema.$defs.masteryQuiz.properties.questions.minItems, 10);
    assert.equal(specSchema.$defs.quizQuestion.properties.optionWhy.minItems, 4);
  });
});
