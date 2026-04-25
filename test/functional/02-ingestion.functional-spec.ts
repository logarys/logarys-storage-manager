import request from "supertest";
import {
  closeFunctionalTestContext,
  createFunctionalTestContext,
  resetFunctionalTestContext,
} from "./helpers/test-suite.helper";
import {
  createLogPayload,
  getTodayDailyCollectionName,
} from "./helpers/test-data.helper";
import { waitUntil } from "./helpers/wait.helper";

describe("JetStream ingestion functional tests", () => {
  const context = createFunctionalTestContext("ingestion");

  beforeEach(async () => {
    await resetFunctionalTestContext(context, {
      ingestionEnabled: true,
      ingestionWorkers: 1,
      ingestionBatchSize: 25,
      ingestionFlushIntervalMs: 1000,
    });

    await context.nats.waitForConsumer(context.stream, context.consumer);
  });

  afterAll(async () => {
    await closeFunctionalTestContext(context);
  });

  it("should consume and store JetStream messages", async () => {
    const collectionName = getTodayDailyCollectionName();

    for (let index = 0; index < 10; index++) {
      await context.nats.publishJson(context.subject, createLogPayload(index));
    }

    await waitUntil(
      async () => {
        const count = await context.mongo.countDocuments(collectionName);
        return count >= 10;
      },
      {
        timeoutMs: 15_000,
        intervalMs: 500,
      },
    );

    const document = await context.mongo
      .db()
      .collection(collectionName)
      .findOne({
        "payload.statusCode": 500,
      });

    expect(document).not.toBeNull();
    expect(document?.tenantId).toBe("locafire");
    expect(document?.app).toBe("booking-api");
  });

  it("should expose queue pending", async () => {
    const response = await request(context.app.getHttpServer())
      .get("/storage/queue/pending")
      .expect(200);

    expect(response.body.totalPending).toBeGreaterThanOrEqual(0);
    expect(response.body.streams[0].stream).toBe(context.stream);
  });
});
