import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import basicAuth from 'express-basic-auth';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { EVK, NODE_ENV } from '../__helpers__';

/** API docs at /docs. Open in development, behind basic auth on staging. */
export function createSwaggerDocs(
  app: INestApplication,
  envConfig: ConfigService,
  environment: string | undefined,
) {
  if (environment === NODE_ENV.STAGE) {
    const user = envConfig.get<string>(EVK.SWAGGER_USER);
    const password = envConfig.get<string>(EVK.SWAGGER_PASSWORD);
    // No credentials set: leave the docs off instead of serving them openly.
    if (!user || !password) return;
    app.use(
      ['/docs', '/docs-json'],
      basicAuth({ challenge: true, users: { [user]: password } }),
    );
  }

  const config = new DocumentBuilder()
    .setTitle('Second Look API')
    .setDescription("The API for Second Look, Grow Rwanda's QA workspace")
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        in: 'header',
      },
      'access-token',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, cleanupOpenApiDoc(document));
}
