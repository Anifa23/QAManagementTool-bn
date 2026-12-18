import { Module } from '@nestjs/common';
import { FeatureController } from './v1/controllers/feature.controller';
import { FeatureService } from './v1/services/feature.service';

@Module({
  controllers: [FeatureController],
  providers: [FeatureService],
  exports: [FeatureService],
})
export class FeatureModule {}
