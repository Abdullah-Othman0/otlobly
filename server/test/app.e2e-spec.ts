import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { TransformInterceptor } from './../src/common/interceptors/transform.interceptor';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    // Mirror main.ts, otherwise the prefix and the response envelope are absent.
    app.setGlobalPrefix('api/v1');
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('/api/v1/health (GET) is public and wrapped', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((res) => {
        const body = res.body as { data?: { ok?: boolean }; success?: boolean };
        if (body.data?.ok !== true) throw new Error('expected data.ok=true');
        if (body.success !== true) throw new Error('expected success=true');
      });
  });

  it('/api/v1/chat/... (POST) rejects an unauthenticated caller', () => {
    return request(app.getHttpServer())
      .post(
        '/api/v1/chat/sessions/11111111-1111-1111-1111-111111111111/messages',
      )
      .send({ content: 'hi' })
      .expect(401);
  });
});
