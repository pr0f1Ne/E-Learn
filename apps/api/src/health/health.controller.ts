import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { ServiceStatus } from '@learnflow/contracts';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(@Inject(HealthService) private readonly healthService: HealthService) {}

  @Get('live')
  live(): ServiceStatus {
    return { status: 'ok', service: 'api', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready(): Promise<ServiceStatus> {
    const dependencies = await this.healthService.checkDependencies();
    if (Object.values(dependencies).some((value) => value === 'down')) {
      throw new ServiceUnavailableException('Một hoặc nhiều dependency chưa sẵn sàng.');
    }
    return { status: 'ok', service: 'api', timestamp: new Date().toISOString(), dependencies };
  }
}
