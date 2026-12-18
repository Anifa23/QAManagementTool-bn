import { Global, Module } from '@nestjs/common';
import { AuditService } from './v1/services/audit.service';

@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
