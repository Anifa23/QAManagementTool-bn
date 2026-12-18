import {
  Controller,
  Get,
  ServiceUnavailableException,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../../auth/decorators/public.decorator';
import { HealthReport, HealthService } from '../services/health.service';

/** GET /health, outside /api/v1 so load balancers can reach it without auth. */
@ApiTags('health')
@Public()
@SkipThrottle()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  async check(): Promise<HealthReport> {
    const report = await this.health.check();
    if (report.status !== 'ok') {
      const down = Object.entries(report.checks)
        .filter(([, status]) => status === 'down')
        .map(([name]) => name);
      throw new ServiceUnavailableException(
        `Not reachable: ${down.join(', ')}.`,
      );
    }
    return report;
  }
}
