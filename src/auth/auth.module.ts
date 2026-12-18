import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UserModule } from '../user/user.module';
import { AuthController } from './v1/controllers/auth.controller';
import { AuthService } from './v1/services/auth.service';

@Module({
  // The secret and the checks are set per call, in AuthService.
  imports: [JwtModule.register({}), UserModule],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
