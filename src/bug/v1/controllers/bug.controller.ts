import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  BugDto,
  CreateBugDto,
  ListBugsDto,
  toBugDto,
  UpdateBugDto,
} from '../dtos/bug.dto';
import { BUG_NOT_FOUND, BugService } from '../services/bug.service';

const bugId = () => Param('id', uuidParam(BUG_NOT_FOUND));
const projectParam = () => Param('id', uuidParam(PROJECT_NOT_FOUND));

@ApiTags('bugs')
@ApiBearerAuth('access-token')
@Controller()
export class BugController {
  constructor(private readonly bugs: BugService) {}

  @Get('projects/:id/bugs')
  @ZodResponse({ type: [BugDto] })
  async list(@projectParam() projectId: string, @Query() query: ListBugsDto) {
    return (await this.bugs.list(projectId, query.filter)).map(toBugDto);
  }

  @Post('projects/:id/bugs')
  @ZodResponse({ status: 201, type: BugDto })
  async create(
    @projectParam() projectId: string,
    @Body() body: CreateBugDto,
    @CurrentUser() actor: User,
  ) {
    return toBugDto(await this.bugs.create(projectId, body, actor));
  }

  @Get('bugs/:id')
  @ZodResponse({ type: BugDto })
  async detail(@bugId() id: string) {
    return toBugDto(await this.bugs.detail(id));
  }

  @Patch('bugs/:id')
  @ZodResponse({ type: BugDto })
  async update(
    @bugId() id: string,
    @Body() body: UpdateBugDto,
    @CurrentUser() actor: User,
  ) {
    return toBugDto(await this.bugs.update(id, body, actor));
  }

  @Delete('bugs/:id')
  @HttpCode(204)
  async remove(@bugId() id: string, @CurrentUser() actor: User): Promise<void> {
    await this.bugs.remove(id, actor);
  }

  @Post('bugs/:id/start')
  @HttpCode(200)
  @ZodResponse({ status: 200, type: BugDto })
  async start(@bugId() id: string, @CurrentUser() actor: User) {
    return toBugDto(await this.bugs.start(id, actor));
  }

  @Post('bugs/:id/fixed')
  @HttpCode(200)
  @ZodResponse({ status: 200, type: BugDto })
  async fixed(@bugId() id: string, @CurrentUser() actor: User) {
    return toBugDto(await this.bugs.markFixed(id, actor));
  }

  @Post('bugs/:id/verify')
  @HttpCode(200)
  @ZodResponse({ status: 200, type: BugDto })
  async verify(@bugId() id: string, @CurrentUser() actor: User) {
    return toBugDto(await this.bugs.verify(id, actor));
  }

  @Post('bugs/:id/reopen')
  @HttpCode(200)
  @ZodResponse({ status: 200, type: BugDto })
  async reopen(@bugId() id: string, @CurrentUser() actor: User) {
    return toBugDto(await this.bugs.reopen(id, actor));
  }
}
