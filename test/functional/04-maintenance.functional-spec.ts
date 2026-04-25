import request from "supertest";
import {
  closeFunctionalTestContext,
  createFunctionalTestContext,
  resetFunctionalTestContext,
} from "./helpers/test-suite.helper";
import { createOldCollectionName } from "./helpers/test-data.helper";

describe("Maintenance functional tests", () => {
  const context = createFunctionalTestContext("maintenance");

  beforeEach(async () => {
    await resetFunctionalTestContext(context, {
      ingestionEnabled: false,
    });
  });

  afterAll(async () => {
    await closeFunctionalTestContext(context);
  });

  it("should dry-run and run retention", async () => {
    const oldCollection = createOldCollectionName();

    await context.mongo.createCollectionWithDocument(oldCollection);
    await context.mongo.insertOldCollectionMetadata(oldCollection);

    const dry = await request(context.app.getHttpServer())
      .post("/storage/maintenance/retention/run")
      .send({
        dryRun: true,
      })
      .expect(201);

    expect(dry.body.droppedCollections).toContain(oldCollection);
    expect(await context.mongo.collectionExists(oldCollection)).toBe(true);

    const run = await request(context.app.getHttpServer())
      .post("/storage/maintenance/retention/run")
      .send({
        dryRun: false,
      })
      .expect(201);

    expect(run.body.droppedCollections).toContain(oldCollection);
    expect(await context.mongo.collectionExists(oldCollection)).toBe(false);
  });
});
