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
import { Roles } from '../../../auth/decorators/roles.decorator';
import { uuidParam } from '../../../common/pipes/uuid-param.pipe';
import { User } from '../../../generated/prisma/client';
import { SystemRole } from '../../../generated/prisma/enums';
import {
  CreateUserDto,
  toUserDto,
  UpdateUserDto,
  UserDto,
} from '../dtos/user.dto';
import { USER_NOT_FOUND, UserService } from '../services/user.service';

@ApiTags('users')
@ApiBearerAuth('access-token')
@Controller()
export class UserController {
  constructor(private readonly users: UserService) {}

  @Get('me')
  @ZodResponse({ type: UserDto })
  me(@CurrentUser() user: User) {
    return toUserDto(user);
  }

  @Get('users')
  @ZodResponse({ type: [UserDto] })
  async list() {
    return (await this.users.list()).map(toUserDto);
  }

  @Post('users')
  @Roles(SystemRole.ADMIN)
  @ZodResponse({ status: 201, type: UserDto })
  async create(@Body() body: CreateUserDto, @CurrentUser() actor: User) {
    return toUserDto(await this.users.create(body, actor));
  }

  @Patch('users/:id')
  @Roles(SystemRole.ADMIN)
  @ZodResponse({ type: UserDto })
  async update(
    @Param('id', uuidParam(USER_NOT_FOUND)) id: string,
    @Body() body: UpdateUserDto,
    @CurrentUser() actor: User,
  ) {
    return toUserDto(await this.users.update(id, body, actor));
  }

  @Delete('users/:id')
  @Roles(SystemRole.ADMIN)
  @HttpCode(204)
  async remove(
    @Param('id', uuidParam(USER_NOT_FOUND)) id: string,
    @CurrentUser() actor: User,
  ): Promise<void> {
    await this.users.remove(id, actor);
  }
}
