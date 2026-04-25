import { del, get, post } from "./helpers/http-test.helper";
import {
  closeFunctionalTestContext,
  createFunctionalTestContext,
  resetFunctionalTestContext,
} from "./helpers/test-suite.helper";
import { createLogPayload } from "./helpers/test-data.helper";
import { waitUntil } from "./helpers/wait.helper";

describe("Index management functional tests", () => {
  const context = createFunctionalTestContext("indexes");

  beforeEach(async () => {
    await resetFunctionalTestContext(context, {
      ingestionEnabled: true,
      ingestionWorkers: 1,
      ingestionBatchSize: 25,
      ingestionFlushIntervalMs: 1000,
    });

    await context.nats.waitForConsumer(context.stream, context.consumer);

    for (let index = 0; index < 50; index++) {
      await context.nats.publishJson(context.subject, createLogPayload(index));
    }

    await waitUntil(
      async () => {
        const collections = await context.mongo
          .db()
          .listCollections({}, { nameOnly: true })
          .toArray();

        const logCollection = collections.find((collection) => {
          return collection.name.startsWith("logs_");
        });

        if (!logCollection) {
          return false;
        }

        const count = await context.mongo.countDocuments(logCollection.name);

        return count >= 50;
      },
      {
        timeoutMs: 30_000,
        intervalMs: 500,
        message: "Expected a logs_* collection with at least 50 documents",
      },
    );
  });

  afterAll(async () => {
    await closeFunctionalTestContext(context);
  });

  async function getExistingLogCollectionName(): Promise<string> {
    const collections = await context.mongo
      .db()
      .listCollections({}, { nameOnly: true })
      .toArray();

    const logCollection = collections.find((collection) => {
      return collection.name.startsWith("logs_");
    });

    if (!logCollection) {
      throw new Error("No logs_* collection found");
    }

    return logCollection.name;
  }

  it("should create inspect cardinality and drop index", async () => {
    const collection = await getExistingLogCollectionName();

    await get(context.app, `/storage/indexes/${collection}`).expect(200);

    const created = await post(context.app, "/storage/indexes")
      .send({
        collection,
        fields: [
          {
            field: "payload.statusCode",
            direction: 1,
          },
          {
            field: "createdAt",
            direction: -1,
          },
        ],
        name: "idx_payload_statusCode_createdAt_test",
      })
      .expect(201);

    expect(created.body.created).toBe(true);

    const inspect = await post(context.app, "/storage/indexes/inspect")
      .send({
        collection,
        name: "idx_payload_statusCode_createdAt_test",
      })
      .expect(201);

    expect(inspect.body.exists).toBe(true);

    const cardinality = await post(context.app, "/storage/indexes/cardinality")
      .send({
        collection,
        field: "payload.statusCode",
        exact: true,
      })
      .expect(201);

    expect(cardinality.body.cardinality).toBeGreaterThan(0);

    const dropped = await del(context.app, "/storage/indexes")
      .send({
        collection,
        indexName: "idx_payload_statusCode_createdAt_test",
      })
      .expect(200);

    expect(dropped.body.dropped).toBe(true);
  });
});
