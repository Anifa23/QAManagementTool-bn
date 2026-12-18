import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { EVK, NODE_ENV } from '../__helpers__';

/**
 * Structured logs (NFR-OPS-3). Credentials are redacted, and request and
 * response bodies are never logged: sources can hold client personal data
 * (NFR-SEC-4, NFR-SEC-5).
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const environment = config.get<string>(EVK.NODE_ENV);
        return {
          pinoHttp: {
            level:
              environment === NODE_ENV.TEST
                ? 'silent'
                : environment === NODE_ENV.DEV
                  ? 'debug'
                  : 'info',
            transport:
              environment === NODE_ENV.DEV
                ? { target: 'pino-pretty', options: { singleLine: true } }
                : undefined,
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'res.headers["set-cookie"]',
              ],
              remove: true,
            },
            autoLogging: {
              ignore: (req) => req.url === '/health',
            },
          },
        };
      },
    }),
  ],
})
export class LoggingModule {}
