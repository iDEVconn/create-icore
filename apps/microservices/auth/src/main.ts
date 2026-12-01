import 'reflect-metadata'; // Nest 12 no longer loads it itself
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions } from '@nestjs/microservices';
import { assertAuthTcpSecret, bootstrapMicroservice, buildTransportMS } from '@icore/shared';
import { AppModule } from './app/app.module';

void bootstrapMicroservice(
  'AUTH',
  async () => {
    // Inside createApp so bootstrapMicroservice logs it and exits 1 in production.
    assertAuthTcpSecret('auth MS', 'apps/microservices/auth/.env');
    return NestFactory.createMicroservice<MicroserviceOptions>(AppModule, buildTransportMS('AUTH'));
  },
  new Logger('Auth-Bootstrap'),
);
