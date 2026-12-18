import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { toBugDto } from '../../../bug/v1/dtos/bug.dto';
import { uuidParam } from '../../../common/pipes/uuid-param.pipe';
import { PROJECT_NOT_FOUND } from '../../../common/utils/project-scope';
import { User } from '../../../generated/prisma/client';
import { toTestCaseDto } from '../../../test-case/v1/dtos/test-case.dto';
import {
  CreateFeatureDto,
  FeatureDetailDto,
  FeatureDto,
  toFeatureDto,
  UpdateFeatureDto,
} from '../dtos/feature.dto';
import { FEATURE_NOT_FOUND, FeatureService } from '../services/feature.service';

@ApiTags('features')
@ApiBearerAuth('access-token')
@Controller()
export class FeatureController {
  constructor(private readonly features: FeatureService) {}

  @Get('projects/:id/features')
  @ZodResponse({ type: [FeatureDto] })
  async list(@Param('id', uuidParam(PROJECT_NOT_FOUND)) projectId: string) {
    return (await this.features.list(projectId)).map(toFeatureDto);
  }

  @Post('projects/:id/features')
  @ZodResponse({ status: 201, type: FeatureDto })
  async create(
    @Param('id', uuidParam(PROJECT_NOT_FOUND)) projectId: string,
    @Body() body: CreateFeatureDto,
    @CurrentUser() actor: User,
  ) {
    return toFeatureDto(await this.features.create(projectId, body, actor));
  }

  @Get('features/:id')
  @ZodResponse({ type: FeatureDetailDto })
  async detail(@Param('id', uuidParam(FEATURE_NOT_FOUND)) id: string) {
    const feature = await this.features.detail(id);
    return {
      ...toFeatureDto(feature),
      testCases: feature.tests.map(toTestCaseDto),
      bugs: feature.bugs.map(toBugDto),
    };
  }

  @Patch('features/:id')
  @ZodResponse({ type: FeatureDto })
  async update(
    @Param('id', uuidParam(FEATURE_NOT_FOUND)) id: string,
    @Body() body: UpdateFeatureDto,
    @CurrentUser() actor: User,
  ) {
    return toFeatureDto(await this.features.update(id, body, actor));
  }

  @Delete('features/:id')
  @HttpCode(204)
  async remove(
    @Param('id', uuidParam(FEATURE_NOT_FOUND)) id: string,
    @CurrentUser() actor: User,
  ): Promise<void> {
    await this.features.remove(id, actor);
  }
}
