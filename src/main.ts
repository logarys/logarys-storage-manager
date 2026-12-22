import "reflect-metadata";
import { readFileSync } from "node:fs";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap(): Promise<void> {
  const cert = process.env.LOGARYS_TLS_CERT_FILE;
  const key = process.env.LOGARYS_TLS_KEY_FILE;
  if ((cert !== undefined || key !== undefined) && (!cert || !key)) {
    throw new Error(
      "LOGARYS_TLS_CERT_FILE and LOGARYS_TLS_KEY_FILE are required together",
    );
  }
  const httpsOptions =
    cert && key
      ? {
          cert: readFileSync(cert),
          key: readFileSync(key),
          minVersion: "TLSv1.2" as const,
        }
      : undefined;
  const app = await NestFactory.create(AppModule, { httpsOptions });

  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.APP_PORT ?? 3000);
  await app.listen(port, process.env.APP_HOST ?? "0.0.0.0");
}

void bootstrap();
