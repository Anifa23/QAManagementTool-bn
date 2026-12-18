import { Module } from '@nestjs/common';
import { UserController } from './v1/controllers/user.controller';
import { UserService } from './v1/services/user.service';

@Module({
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
