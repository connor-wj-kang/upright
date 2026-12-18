import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';

import {
  checkI18n,
  collectReferencedMessageKeys,
  extractMessages,
  extractReferencedMessageKeys,
  extractTokens,
  validateCatalogs,
} from './check-i18n.mts';

const repoRoot = path.resolve(import.meta.dirname, '..');
const scriptPath = path.resolve(import.meta.dirname, 'check-i18n.mts');

describe('check-i18n', () => {
  it('extracts sorted unique placeholder and markup tokens', () => {
    expect(
      extractTokens(
        'Theme: {#value}{theme}{/value} · Notifications: {#value}{notifications}{/value}',
      ),
    ).toBe('#value, /value, notifications, theme');
    expect(extractTokens('Plain text without placeholders')).toBe('');
  });

  it('strips $schema when extracting messages from a catalog', () => {
    expect(
      extractMessages({
        $schema: 'https://inlang.com/schema/inlang-message-format',
        app_title: 'Upright',
      }),
    ).toEqual({
      app_title: 'Upright',
    });
  });

  it('extracts message keys from dot access, bracket access, aliased imports, and ParaglideMessage', () => {
    const source = `
      import { m as msg, nav_home, type LocalizedString } from '@/paraglide/messages';
      import * as allMessages from '../paraglide/messages';
      import { direct_subpath } from '@/paraglide/messages/direct_subpath';

      const a = m.dot_key;
      const b = m['single_bracket_key'];
      const c = m["double_bracket_key"];
      const d = msg.aliased_dot_key;
      const e = allMessages['namespace_bracket_key'];
      const f = <ParaglideMessage message={paraglide_prop_key} />;
      const g = <Alert message={unrelated_prop} />;
    `;

    const keys = extractReferencedMessageKeys(source);
    expect([...keys].sort()).toEqual([
      'aliased_dot_key',
      'direct_subpath',
      'dot_key',
      'double_bracket_key',
      'namespace_bracket_key',
      'nav_home',
      'paraglide_prop_key',
      'single_bracket_key',
    ]);
  });

  it('rejects empty, whitespace-only, non-string, missing, extra, placeholder-mismatched, and unused keys', () => {
    const catalogs = new Map<string, Record<string, unknown>>([
      [
        'en',
        {
          empty_base: '',
          good_key: 'Hello {name}',
          missing_in_zh: 'Only in English',
          non_string_base: 42,
          placeholder_key: 'At least {min} chars',
          unused_key: 'Orphaned text',
          whitespace_zh: 'Visible label',
        },
      ],
      [
        'zh-CN',
        {
          empty_base: '非空',
          extra_in_zh: '多余的键',
          good_key: '你好 {name}',
          non_string_base: '有效',
          placeholder_key: '至少 {max} 个字符',
          unused_key: '孤立文本',
          whitespace_zh: '   \t\n  ',
        },
      ],
    ]);

    const errors = validateCatalogs({
      baseLocale: 'en',
      catalogs,
      locales: ['en', 'zh-CN'],
      referencedKeys: new Set([
        'empty_base',
        'good_key',
        'missing_in_zh',
        'non_string_base',
        'placeholder_key',
        'whitespace_zh',
      ]),
    });

    expect(errors).toEqual([
      'en:empty_base must not be empty or whitespace-only.',
      'en:non_string_base must be a string message.',
      'zh-CN: missing key "missing_in_zh" (present in en)',
      'zh-CN: unexpected extra key "extra_in_zh" (absent from en)',
      'zh-CN:placeholder_key placeholder mismatch — expected [min], got [max]',
      'zh-CN:whitespace_zh must not be empty or whitespace-only.',
      'Unused message key "unused_key" (not referenced in src/).',
    ]);
  });

  it('ignores generated src/paraglide and test files when collecting referenced keys', async () => {
    const tempRoot = await fs.mkdtemp(
      path.join(os.tmpdir(), 'upright-check-i18n-test-'),
    );

    try {
      await fs.mkdir(path.join(tempRoot, 'project.inlang'), {
        recursive: true,
      });
      await fs.mkdir(path.join(tempRoot, 'messages'), { recursive: true });
      await fs.mkdir(path.join(tempRoot, 'src', 'paraglide'), {
        recursive: true,
      });
      await fs.mkdir(path.join(tempRoot, 'src', 'components'), {
        recursive: true,
      });

      await fs.writeFile(
        path.join(tempRoot, 'project.inlang', 'settings.json'),
        JSON.stringify({
          baseLocale: 'en',
          locales: ['en', 'zh-CN'],
          'plugin.inlang.messageFormat': {
            pathPattern: './messages/{locale}.json',
          },
        }),
        'utf8',
      );
      await fs.writeFile(
        path.join(tempRoot, 'messages', 'en.json'),
        JSON.stringify({
          active_key: 'Active',
          test_only_key: 'Only used in test',
        }),
        'utf8',
      );
      await fs.writeFile(
        path.join(tempRoot, 'messages', 'zh-CN.json'),
        JSON.stringify({
          active_key: '启用',
          test_only_key: '仅在测试中使用',
        }),
        'utf8',
      );
      await fs.writeFile(
        path.join(tempRoot, 'src', 'paraglide', 'messages.js'),
        'export const m = { active_key: () => "", test_only_key: () => "" };\n',
        'utf8',
      );
      await fs.writeFile(
        path.join(tempRoot, 'src', 'components', 'demo.tsx'),
        'import { m } from "@/paraglide/messages";\nexport const label = m.active_key;\n',
        'utf8',
      );
      await fs.writeFile(
        path.join(tempRoot, 'src', 'components', 'demo.test.tsx'),
        'import { m } from "@/paraglide/messages";\nexport const testLabel = m.test_only_key;\n',
        'utf8',
      );

      const collected = await collectReferencedMessageKeys(
        path.join(tempRoot, 'src'),
      );
      expect([...collected]).toEqual(['active_key']);

      const result = await checkI18n(tempRoot);
      expect(result.ok).toBe(false);
      expect(result.errors).toEqual([
        'Unused message key "test_only_key" (not referenced in src/).',
      ]);
    } finally {
      await fs.rm(tempRoot, { force: true, recursive: true });
    }
  });

  it('passes against the current repository catalogs with zero false positives', async () => {
    const result = await checkI18n(repoRoot);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.localeCount).toBeGreaterThanOrEqual(2);
    expect(result.keyCount).toBeGreaterThanOrEqual(115);
  });

  it('exits 0 when executed directly via CLI on the current repository', () => {
    const cliResult = spawnSync(process.execPath, [scriptPath], {
      cwd: repoRoot,
      encoding: 'utf8',
    });

    expect(cliResult.status).toBe(0);
    expect(cliResult.stdout).toContain('i18n:check passed');
  });
});
