import { INestApplication, ValidationPipe, Type } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import type { Server } from "http";
import { AppModule } from "../../../src/app.module";

export class AppTestHelper {
  private app: INestApplication | null = null;

  async start(): Promise<INestApplication> {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    this.app = moduleFixture.createNestApplication();

    this.app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await this.app.init();

    return this.app;
  }

  async stop(): Promise<void> {
    if (!this.app) {
      return;
    }

    await this.app.close();
    this.app = null;
  }

  get<T>(provider: Type<T>): T {
    if (!this.app) throw new Error("Nest application is not started");
    return this.app.get(provider);
  }
  getHttpServer(): Server {
    if (!this.app) {
      throw new Error("Nest application is not started");
    }

    return this.app.getHttpServer() as Server;
  }
}
