import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const readWorkspaceFile = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

describe('Scoped Home Capsule Scope Verification (Two Action Cards Only)', () => {
  it('keeps zero hardcoded dashboard examples in HomeScreen, Layout, and i18n bundles', () => {
    const files = [
      'src/pages/HomeScreen.tsx',
      'src/components/Layout.tsx',
      'src/i18n/en.json',
      'src/i18n/kn.json'
    ];
    const forbiddenLiterals = ['12,400', '12400', '2180', '2,180', '2025-26', '2025–26', '2210', '2,210'];

    for (const file of files) {
      const content = readWorkspaceFile(file);
      for (const literal of forbiddenLiterals) {
        assert.equal(
          content.includes(literal),
          false,
          `${file} must not contain hardcoded literal "${literal}"`
        );
      }
    }
  });

  it('isolates cylindrical rounded-full capsules strictly to the two action cards while restoring Layout & retro cards', () => {
    const capsuleComponents = readWorkspaceFile('src/components/CapsuleComponents.tsx');
    const homeScreen = readWorkspaceFile('src/pages/HomeScreen.tsx');
    const layout = readWorkspaceFile('src/components/Layout.tsx');

    // Only CapsuleActionCard is exported from CapsuleComponents.tsx
    assert.match(capsuleComponents, /export const CapsuleActionCard/);
    assert.match(capsuleComponents, /rounded-full/);
    assert.equal(capsuleComponents.includes('CapsuleProfileCard'), false);
    assert.equal(capsuleComponents.includes('CapsuleInformationCard'), false);
    assert.equal(capsuleComponents.includes('CapsuleMetricCard'), false);
    assert.equal(capsuleComponents.includes('CapsuleMarketCard'), false);

    // HomeScreen uses CapsuleActionCard only for Scan & Plan and restores DIAGNOSIS_LOG.DAT retro window
    assert.equal((homeScreen.match(/<CapsuleActionCard/g) || []).length, 2);
    assert.match(homeScreen, /DIAGNOSIS_LOG\.DAT/);

    // Layout restores original 390px retro PWA shell and rounded-xl bottom nav
    assert.match(layout, /max-w-\[390px\]/);
    assert.match(layout, /rounded-xl/);
  });
});
