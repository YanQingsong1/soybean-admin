import cluster from 'node:cluster';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
// import { constants } from 'zlib';

import fastifyCompress from '@fastify/compress';
import fastifyCsrf from '@fastify/csrf-protection';
import fastifyStatic from '@fastify/static';
import {
  HttpStatus,
  Logger,
  UnprocessableEntityException,
  ValidationError,
  ValidationPipe,
  ValidationPipeOptions,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { useContainer } from 'class-validator';

import { initDocSwagger } from '@lib/bootstrap/swagger/init-doc.swagger';
import { ConfigKeyPaths, IAppConfig, ICorsConfig } from '@lib/config';
import { createFastifyAdapter, configureFastify } from '@lib/infra/adapter/fastify.adapter';
import { registerHelmet } from '@lib/infra/adapter/security.adapter';
import { RedisUtility } from '@lib/shared/redis/redis.util';
import { isDevEnvironment, isMainProcess } from '@lib/utils/env';

import { AppModule } from './app.module';

interface ValidationErrors {
  [key: string]: string[] | ValidationErrors;
}

const validationPipeOptions: ValidationPipeOptions = {
  transform: true,
  whitelist: true,
  transformOptions: { enableImplicitConversion: true },
  errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
  exceptionFactory: (errors: ValidationError[]) => {
    const formattedErrors = formatErrors(errors);
    return new UnprocessableEntityException({
      message: 'Validation failed',
      errors: formattedErrors,
    });
  },
};

function formatErrors(
  errors: ValidationError[],
  parentPath: string = '',
): ValidationErrors {
  return errors.reduce((acc, error) => {
    const property = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;

    if (error.constraints) {
      acc[property] = Object.values(error.constraints);
    }

    if (error.children && error.children.length > 0) {
      const nestedErrors = formatErrors(error.children, property);
      // 合并嵌套错误
      acc[property] = { ...acc[property], ...nestedErrors };
    }

    return acc;
  }, {} as ValidationErrors);
}

async function bootstrap() {
  await RedisUtility.client();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createFastifyAdapter() as any,
    { abortOnError: true },
  );

  await configureFastify(app);

  const configService = app.get(ConfigService<ConfigKeyPaths>);
  const { port } = configService.get<IAppConfig>('app', { infer: true });
  const corsConfig = configService.get<ICorsConfig>('cors', { infer: true });

  useContainer(app.select(AppModule), { fallbackOnErrors: true });

  if (corsConfig.enabled) {
    app.enableCors(corsConfig.corsOptions);
  }

  const GLOBAL_PREFIX = 'v1';
  app.setGlobalPrefix(GLOBAL_PREFIX);

  app.useGlobalPipes(new ValidationPipe(validationPipeOptions));

  initDocSwagger(app, configService);

  // @ts-ignore
  await app.register(fastifyCompress, { encodings: ['gzip', 'deflate'] });
  // await app.register(fastifyCompress, { brotliOptions: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } });
  // TODO
  await app.register(fastifyCsrf as any);

  const publicPath = join(__dirname, '..', '..', '..', 'public');
  // @ts-ignore
  await app.register(fastifyStatic, {
    root: publicPath,
    prefix: '/',
    wildcard: false,
    decorateReply: false,
  });

  const fastifyInstance = app.getHttpAdapter().getInstance();
  fastifyInstance.after(() => {
    fastifyInstance.get('/*', async (request, reply) => {
      if (request.url.startsWith('/v1/')) {
        reply.status(404).send({ statusCode: 404, message: 'Not Found' });
        return;
      }
      const indexHtml = readFileSync(join(publicPath, 'index.html'), 'utf-8');
      reply.type('text/html').send(indexHtml);
    });
  });

  // 注册 Helmet 安全中间件
  // @description 提供基本的安全防护，包括 XSS、CSP、HSTS 等
  // @link https://github.com/helmetjs/helmet
  // @link https://github.com/fastify/fastify-helmet
  // 本地环境不开启,具体配置请参考官方文档
  await registerHelmet(app.getHttpAdapter().getInstance() as any, {
    contentSecurityPolicy: isDevEnvironment
      ? false
      : {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
            scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https:'],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'", 'https:', 'wss:'],
          },
        },
  });

  await app.listen(port, '0.0.0.0', async () => {
    const url = await app.getUrl();
    const { pid } = process;
    const env = cluster.isPrimary;
    const prefix = env ? 'P' : 'W';

    if (!isMainProcess) return;

    const logger = new Logger('NestApplication');
    logger.log(`[${prefix + pid}] Server running on ${url}`);
  });
}

bootstrap();
