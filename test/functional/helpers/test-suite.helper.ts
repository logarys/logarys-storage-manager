import { AppTestHelper } from "./app-test.helper";
import { MongoTestHelper } from "./mongo-test.helper";
import { NatsTestHelper } from "./nats-test.helper";

export interface FunctionalTestContext {
  database: string;
  stream: string;
  consumer: string;
  subjectPrefix: string;
  subjects: string;
  subject: string;

  mongo: MongoTestHelper;
  nats: NatsTestHelper;
  app: AppTestHelper;

  mongoIsConnected?: boolean;
  natsIsConnected?: boolean;
}
export function createFunctionalTestContext(
  scope: string,
): FunctionalTestContext {
  const now = Date.now();
  const random = Math.random().toString(16).slice(2);

  const safeScope = scope.replace(/[^a-zA-Z0-9_]/g, "_");

  const database = `logarys_functional_${safeScope}_${now}_${random}`;
  const stream = `LOGS_${safeScope.toUpperCase()}_${now}_${random}`.replace(
    /[^A-Z0-9_]/g,
    "_",
  );
  const consumer = `consumer_${safeScope}_${now}_${random}`.replace(
    /[^a-zA-Z0-9_]/g,
    "_",
  );

  const subjectPrefix = `test.${safeScope}.${now}.${random}`;
  const subjects = `${subjectPrefix}.>`;
  const subject = `${subjectPrefix}.booking-api`;

  return {
    database,
    stream,
    consumer,
    subjectPrefix,
    subjects,
    subject,

    mongo: new MongoTestHelper(
      process.env.MONGODB_URI ?? "mongodb://localhost:27017",
      database,
    ),

    nats: new NatsTestHelper(process.env.NATS_URL ?? "nats://localhost:4222"),

    app: new AppTestHelper(),
  };
}

export async function resetFunctionalTestContext(
  context: FunctionalTestContext,
  options: {
    ingestionEnabled?: boolean;
    ingestionWorkers?: number;
    ingestionBatchSize?: number;
    ingestionFlushIntervalMs?: number;
  } = {},
): Promise<void> {
  await context.app.stop().catch(() => undefined);

  process.env.MONGODB_DATABASE = context.database;
  process.env.NATS_STREAM = context.stream;
  process.env.NATS_CONSUMER = context.consumer;
  process.env.NATS_SUBJECTS = context.subjects;
  process.env.API_TOKEN = "functional-test-token";
  process.env.PUBLIC_METRICS = "false";

  process.env.INGESTION_ENABLED = String(options.ingestionEnabled ?? false);
  process.env.INGESTION_WORKERS = String(options.ingestionWorkers ?? 1);
  process.env.INGESTION_BATCH_SIZE = String(options.ingestionBatchSize ?? 25);
  process.env.INGESTION_FLUSH_INTERVAL_MS = String(
    options.ingestionFlushIntervalMs ?? 1000,
  );
  process.env.INGESTION_MALFORMED_MESSAGE_STRATEGY = "term";

  if (!context.mongoIsConnected) {
    await context.mongo.connect();
    context.mongoIsConnected = true;
  }

  if (!context.natsIsConnected) {
    await context.nats.connect();
    context.natsIsConnected = true;
  }

  await context.mongo.resetDatabase();
  await context.nats.recreateStream(context.stream, [context.subjects]);

  await context.app.start();
}

export async function closeFunctionalTestContext(
  context: FunctionalTestContext,
): Promise<void> {
  await context.app.stop().catch(() => undefined);
  await context.nats.deleteStream(context.stream).catch(() => undefined);
  await context.nats.disconnect().catch(() => undefined);
  await context.mongo.resetDatabase().catch(() => undefined);
  await context.mongo.disconnect().catch(() => undefined);
}
