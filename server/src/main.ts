import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { TelegramService } from './modules/telegram/telegram.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const configService = app.get(ConfigService);

  app.use(helmet());
  app.enableCors({
    origin: configService.get<string[]>('corsOrigin') ?? ['*'],
    credentials: true,
  });
  app.setGlobalPrefix('api/v1');
  const telegram = app.get(TelegramService);
  app.useGlobalFilters(
    new HttpExceptionFilter((msg) => void telegram.alert(msg)),
  );
  app.useGlobalInterceptors(new TransformInterceptor());

  const port = configService.get<number>('port') ?? 3000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}/api/v1`);
}
void bootstrap();
