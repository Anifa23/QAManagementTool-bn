import { Module } from '@nestjs/common';
import { FeatureModule } from '../feature/feature.module';
import { ProjectController } from './v1/controllers/project.controller';
import { ProjectService } from './v1/services/project.service';

@Module({
  imports: [FeatureModule],
  controllers: [ProjectController],
  providers: [ProjectService],
  exports: [ProjectService],
})
export class ProjectModule {}
