import { Module } from '@nestjs/common';
import { HealthController } from './v1/controllers/health.controller';
import { HealthService } from './v1/services/health.service';

@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
