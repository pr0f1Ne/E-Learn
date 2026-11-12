import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HealthController } from './health.controller.js';
import type { HealthService } from './health.service.js';

function createController(dependencies: Record<string, 'up' | 'down'>): HealthController {
  const healthService = {
    checkDependencies: vi.fn().mockResolvedValue(dependencies),
  } as unknown as HealthService;

  return new HealthController(healthService);
}

describe('HealthController', () => {
  it('reports the API process as live', () => {
    expect(createController({}).live()).toMatchObject({ status: 'ok', service: 'api' });
  });

  it('reports ready only when all required dependencies are up', async () => {
    await expect(
      createController({ postgres: 'up', redis: 'up', storage: 'up' }).ready(),
    ).resolves.toMatchObject({
      status: 'ok',
      dependencies: { postgres: 'up', redis: 'up', storage: 'up' },
    });
  });

  it('returns unavailable when a required dependency is down', async () => {
    await expect(
      createController({ postgres: 'up', redis: 'down', storage: 'up' }).ready(),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
