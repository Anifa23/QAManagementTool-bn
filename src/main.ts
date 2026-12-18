import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { EVK, NODE_ENV } from './__helpers__';
import { AppModule } from './app.module';
import {
  corsAllowedOrigins,
  corsOptions,
  createCommonServerStart,
  createSwaggerDocs,
} from './__bootstrap__';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    // Bodies are parsed in createCommonServerStart, with an explicit size limit.
    bodyParser: false,
  });
  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService);
  const environment = config.get<string>(EVK.NODE_ENV);

  // Trust exactly one reverse proxy, so `req.ip` is the real client address
  // for rate limiting and the audit log, and a client can't forge it.
  app.set('trust proxy', 1);

  app.enableCors(
    corsOptions(
      corsAllowedOrigins({
        appUrl: config.get<string>(EVK.APP_URL),
        environment,
      }),
    ),
  );
  app.use(helmet());
  app.enableShutdownHooks();

  createCommonServerStart(app);

  if (environment === NODE_ENV.DEV || environment === NODE_ENV.STAGE) {
    createSwaggerDocs(app, config, environment);
  }

  await app.listen(config.getOrThrow<number>(EVK.PORT));
}
void bootstrap();
