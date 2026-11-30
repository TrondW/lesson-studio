import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { specToPlayerManifest, resolveAssetUrl } from '../packages/player/spec-adapter.js';
import {
  registerSlideType,
  getSlideRenderer,
  listRegisteredSlideTypes,
  renderSlide,
  parsePrefixTolerantNumber,
} from '../packages/player/slide-renderers.js';
import { buildAutoCaptions } from '../packages/player/lesson-player.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMPILER = path.join(ROOT, 'packages', 'themes', 'compile-design-md.mjs');

describe('Built-in DESIGN.md Themes & WCAG AA Compiler', () => {
  const BUILTIN_THEMES = ['editorial-monograph', 'blueprint-technical', 'clean-studio'];

  for (const theme of BUILTIN_THEMES) {
    it(`passes compile-design-md.mjs --check for ${theme} with all 40 WCAG AA checks`, () => {
      const themeDir = path.join(ROOT, 'packages', 'themes', theme);
      const designMd = path.join(themeDir, 'DESIGN.md');
      const themeCss = path.join(themeDir, 'theme.css');
      const contractPath = path.join(themeDir, 'design-contract.json');

      assert.ok(fs.existsSync(designMd), `Missing ${designMd}`);
      assert.ok(fs.existsSync(themeCss), `Missing compiled ${themeCss}`);
      assert.ok(fs.existsSync(contractPath), `Missing compiled ${contractPath}`);

      const output = execFileSync(process.execPath, [COMPILER, '--in', designMd, '--check'], {
        encoding: 'utf8',
      });
      assert.match(output, /PASS:/);
      assert.match(output, /40 WCAG AA contrast checks passed/);

      const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
      assert.equal(contract.themeName, theme);
      assert.equal(contract.contrastReport.valid, true);
      assert.equal(contract.contrastReport.pairCount, 40);

      const css = fs.readFileSync(themeCss, 'utf8');
      assert.match(css, /@layer ls\.tokens, ls\.base, ls\.player, ls\.kit, ls\.theme;/);
      assert.match(css, /@layer ls\.theme \{/);
    });
  }

  it('validates TEMPLATE/DESIGN.md cleanly with compile-design-md.mjs --check', () => {
    const templateDesign = path.join(ROOT, 'packages', 'themes', 'TEMPLATE', 'DESIGN.md');
    const templateReadme = path.join(ROOT, 'packages', 'themes', 'TEMPLATE', 'README.md');
    assert.ok(fs.existsSync(templateDesign));
    assert.ok(fs.existsSync(templateReadme));
    const output = execFileSync(process.execPath, [COMPILER, '--in', templateDesign, '--check'], {
      encoding: 'utf8',
    });
    assert.match(output, /PASS:/);
    assert.match(output, /40 WCAG AA contrast checks passed/);
  });
});

describe('spec-adapter.js (Domain-Agnostic Spec Normalization)', () => {
  it('normalizes a domain-agnostic spec.json with storagePrefix, assetBasePath, cdnOrigin, and diagramMap', () => {
    const rawSpec = {
      id: 'acoustics-01',
      code: 'ACOU 101',
      title: 'Standing Waves in Open Pipes',
      deck: {
        slides: [
          {
            id: 's01',
            type: 'cover',
            layout: 'full-bleed',
            media: { src: 'img/pipe-hero.webp', alt: 'Acoustic resonance tube' },
          },
          {
            id: 's02',
            type: 'concept',
            layout: 'bleed-diagram',
            diagram: { spec: 'wave-harmonics' },
          },
          {
            id: 's03',
            type: 'quiz',
            questions: [
              { stem: 'What happens to wavelength when frequency doubles?', opts: ['Halves', 'Doubles'], ans: 0 },
            ],
          },
        ],
      },
    };

    const customDiagram = { id: 'wave-harmonics', title: 'Harmonic Modes' };
    const manifest = specToPlayerManifest(rawSpec, {
      config: {
        displayName: 'Acoustics Conservatory',
        storagePrefix: 'acoustics.studio',
        assetBasePath: '/media/acoustics/',
        cdnOrigin: 'https://cdn.example.edu/',
        theme: 'blueprint-technical',
      },
      diagramMap: { 'wave-harmonics': customDiagram },
    });

    assert.equal(manifest.id, 'acoustics-01');
    assert.equal(manifest.code, 'ACOU 101');
    assert.equal(manifest.storagePrefix, 'acoustics.studio');
    assert.equal(manifest.assetBasePath, '/media/acoustics/');
    assert.equal(manifest.cdnOrigin, 'https://cdn.example.edu/');
    assert.equal(manifest.theme, 'blueprint-technical');
    assert.equal(manifest.hasQuiz, true);
    assert.equal(manifest.slides.length, 3);
    assert.equal(manifest.slides[0].media.src, 'https://cdn.example.edu/media/acoustics/img/pipe-hero.webp');
    assert.deepEqual(manifest.slides[1].diagram.spec, customDiagram);
    assert.deepEqual(manifest.slides[2].questions[0].options, ['Halves', 'Doubles']);
    assert.equal(manifest.slides[2].questions[0].answer, 0);
  });

  it('leaves external URLs untouched in resolveAssetUrl', () => {
    const external = 'https://images.example.org/specimen.jpg';
    assert.equal(resolveAssetUrl(external, { cdnOrigin: 'https://cdn.example.edu' }), external);
  });
});

describe('slide-renderers.js Registry & Extensibility', () => {
  it('pre-registers all 19 core slide types (+ media alias) and all 10 interactive lab slide types', () => {
    const registered = new Set(listRegisteredSlideTypes());
    const expectedCore = [
      'cover', 'opening', 'photo', 'media', 'concept', 'check', 'compare',
      'table', 'stages', 'key-number', 'summary', 'quiz', 'prediction',
      'equation-machine', 'balance', 'video-screening', 'field-trip',
      'lab-sheet', 'fault-clinic', 'crit-room',
    ];
    const expectedLabs = [
      'tactile-reveal', 'draw-predict', 'discovery-sandbox', 'curation-wall',
      'triage-sheet', 'visual-forensics', 'video-timing', 'spatial-bench',
      'virtual-crit', 'socratic-mentor',
    ];

    for (const type of [...expectedCore, ...expectedLabs]) {
      assert.ok(registered.has(type), `Expected slide type "${type}" to be pre-registered`);
      assert.ok(getSlideRenderer(type), `getSlideRenderer("${type}") should return a definition`);
    }
  });

  it('registers, retrieves, renders, updates, and destroys custom slide types cleanly', () => {
    let stateReceived = null;
    let destroyed = false;

    registerSlideType('custom-oscilloscope', {
      layout: 'bleed-diagram',
      render(slide) {
        return {
          el: { tagName: 'SECTION', dataset: { type: slide.type } },
          setState(patch) {
            stateReceived = patch;
          },
          destroy() {
            destroyed = true;
          },
        };
      },
    });

    const def = getSlideRenderer('custom-oscilloscope');
    assert.ok(def);
    assert.equal(def.layout, 'bleed-diagram');

    const handle = renderSlide({ type: 'custom-oscilloscope', heading: 'Wave Probe' }, {});
    assert.equal(handle.el.dataset.type, 'custom-oscilloscope');

    handle.setState({ frequencyHz: 440 });
    assert.deepEqual(stateReceived, { frequencyHz: 440 });

    handle.destroy();
    assert.equal(destroyed, true);

    // Calling setState after destroy is a safe no-op
    stateReceived = null;
    handle.setState({ frequencyHz: 880 });
    assert.equal(stateReceived, null);
  });

  it('parses prefix- and unit-tolerant numeric inputs across domains', () => {
    assert.equal(parsePrefixTolerantNumber('440 Hz'), 440);
    assert.equal(parsePrefixTolerantNumber('$12.50'), 12.5);
    assert.equal(parsePrefixTolerantNumber('3/4'), 0.75);
    assert.equal(parsePrefixTolerantNumber('101.3 kPa'), 101.3);
    assert.ok(Number.isNaN(parsePrefixTolerantNumber('')));
  });
});

describe('lesson-player.js & lesson-player.css Contracts', () => {
  it('declares canonical @layer order and zero legacy .cs-* selectors in lesson-player.css', () => {
    const cssPath = path.join(ROOT, 'packages', 'player', 'lesson-player.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    assert.match(css, /@layer ls\.tokens, ls\.base, ls\.player, ls\.kit, ls\.theme;/);
    assert.equal(/\.cs-[a-z0-9_-]+/i.test(css), false, 'lesson-player.css must contain zero .cs-* selectors');
    assert.match(css, /container-type:\s*size/);
    assert.match(css, /@media\s*\(max-width:\s*1024px\)/);
    assert.match(css, /@media\s*\(max-width:\s*720px\)/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(css, /@media\s*\(pointer:\s*coarse\)/);
  });

  it('builds timed virtual-script captions safely without splitting decimals', () => {
    const { captions, duration } = buildAutoCaptions(
      'Sound travels at 343.2 m/s in dry air. Doubling frequency halves the wavelength.'
    );
    assert.equal(captions.length, 2);
    assert.match(captions[0].text, /343\.2 m\/s/);
    assert.ok(duration >= 4);
    assert.ok(captions[1].start > captions[0].end);
  });
});
