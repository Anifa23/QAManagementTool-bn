import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { uuidParam } from '../../../common/pipes/uuid-param.pipe';
import { PROJECT_NOT_FOUND } from '../../../common/utils/project-scope';
import { User } from '../../../generated/prisma/client';
import {
  CreateProjectDto,
  ListProjectsDto,
  ProjectDetailDto,
  ProjectDto,
  toProjectDto,
  UpdateProjectDto,
} from '../dtos/project.dto';
import { ProjectService } from '../services/project.service';

@ApiTags('projects')
@ApiBearerAuth('access-token')
@Controller('projects')
export class ProjectController {
  constructor(private readonly projects: ProjectService) {}

  @Get()
  @ZodResponse({ type: [ProjectDto] })
  async list(@Query() query: ListProjectsDto) {
    return (await this.projects.list(query.department)).map(toProjectDto);
  }

  @Get(':id')
  @ZodResponse({ type: ProjectDetailDto })
  async detail(@Param('id', uuidParam(PROJECT_NOT_FOUND)) id: string) {
    const { project, counts } = await this.projects.detail(id);
    return { ...toProjectDto(project), counts };
  }

  @Post()
  @ZodResponse({ status: 201, type: ProjectDto })
  async create(@Body() body: CreateProjectDto, @CurrentUser() actor: User) {
    return toProjectDto(await this.projects.create(body, actor));
  }

  @Patch(':id')
  @ZodResponse({ type: ProjectDto })
  async update(
    @Param('id', uuidParam(PROJECT_NOT_FOUND)) id: string,
    @Body() body: UpdateProjectDto,
    @CurrentUser() actor: User,
  ) {
    return toProjectDto(await this.projects.update(id, body, actor));
  }
}
