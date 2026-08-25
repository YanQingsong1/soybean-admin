import fastifyMultipart from '@fastify/multipart';
import { Logger } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';

import { USER_AGENT } from '@lib/constants/rest.constant';

export function createFastifyAdapter(): FastifyAdapter {
  const adapter = new FastifyAdapter({
    logger: false,
  });

  return adapter;
}

export async function configureFastify(app: NestFastifyApplication): Promise<void> {
  const adapter = app.getHttpAdapter() as FastifyAdapter;
  const instance = adapter.getInstance();

  // 在 NestJS 11.x 中，直接使用 instance 注册插件
  // @ts-ignore
  await instance.register(fastifyMultipart, {
    limits: {
      fields: 10,
      fileSize: 1024 * 1024 * 6,
      files: 5,
    },
  });

  instance.addHook('onError', async (request, reply) => {
    const ip = request.ip;
    const userAgent = request.headers[USER_AGENT];
    const url = request.url;

    Logger.log(
      `NotFound: IP:${ip}, UA+${userAgent}, URL=${url}`,
      'fastify.adapter',
    );

    reply.status(500).send({ error: 'error' });
  });
}
