import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readDeployScript(): string {
  const pkg: unknown = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8')
  );
  if (typeof pkg !== 'object' || pkg === null) return '';
  const scripts: unknown = Reflect.get(pkg, 'scripts');
  if (typeof scripts !== 'object' || scripts === null) return '';
  const deploy: unknown = Reflect.get(scripts, 'deploy');
  return typeof deploy === 'string' ? deploy : '';
}

describe('worker deploy script', () => {
  it('stamps the deployed commit into GIT_SHA, which /status reports as version', () => {
    expect(readDeployScript()).toContain('--var GIT_SHA:$(git rev-parse --short HEAD)');
  });
});
