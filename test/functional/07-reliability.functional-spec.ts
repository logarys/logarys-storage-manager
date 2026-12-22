import { JetStreamObservabilityService } from "../../src/observability/jetstream-observability.service";
import request from "supertest";
import { get, post } from "./helpers/http-test.helper";
import {
  createFunctionalTestContext,
  resetFunctionalTestContext,
  closeFunctionalTestContext,
} from "./helpers/test-suite.helper";
import {
  createOldCollectionName,
  getTodayDailyCollectionName,
} from "./helpers/test-data.helper";
import { wait, waitUntil } from "./helpers/wait.helper";
import { MongoLockService } from "../../src/lock/mongo-lock.service";
import { MongoDbService } from "../../src/mongodb/mongodb.service";
import { MaintenanceSchedulerService } from "../../src/maintenance/maintenance-scheduler.service";
import { LogNormalizerService } from "../../src/ingestion/log-normalizer.service";
import { JsMsg } from "nats";

describe("Storage audit regressions", () => {
  const ctx = createFunctionalTestContext("reliability");
  beforeEach(async () => {
    await resetFunctionalTestContext(ctx, {
      ingestionEnabled: true,
      ingestionWorkers: 2,
      ingestionFlushIntervalMs: 50,
    });
    await ctx.nats.waitForConsumer(ctx.stream, ctx.consumer);
  });
  afterAll(() => closeFunctionalTestContext(ctx));

  const publish = (event: Record<string, unknown>) =>
    ctx.nats.publishJson(ctx.subject, event);
  const settled = async (expected: number) => {
    await waitUntil(
      async () => {
        const info = await ctx.nats.getConsumerInfo(ctx.stream, ctx.consumer);
        return (
          info.delivered.stream_seq >= expected &&
          info.num_pending === 0 &&
          info.num_ack_pending === 0
        );
      },
      { timeoutMs: 10000, intervalMs: 50 },
    );
  };
  it("retains a single occurrence on replay across midnight and records query bounds", async () => {
    const now = new Date();
    const earlier = new Date(now.getTime() - 4 * 86400000);
    const yesterday = new Date(now.getTime() - 86400000);
    const event = {
      eventId: "immutable-1",
      eventFingerprint: "a".repeat(64),
      pipelineId: "first",
      receivedAt: yesterday.toISOString(),
      normalizedLog: {
        timestamp: earlier.toISOString(),
        message: "marker",
        level: "ERROR",
      },
    };
    await publish(event);
    await settled(1);
    await publish({ ...event, receivedAt: now.toISOString() });
    await settled(2);
    const old =
      "logs_" + yesterday.toISOString().slice(0, 10).replace(/-/g, "_");
    expect(await ctx.mongo.countDocuments(old)).toBe(1);
    expect(await ctx.mongo.countDocuments(getTodayDailyCollectionName())).toBe(
      0,
    );
    const meta = await ctx.mongo
      .db()
      .collection("logarys_storage_collections")
      .findOne({ name: old });
    expect(meta).toMatchObject({
      eventBoundsVersion: 1,
      minEventTime: earlier,
      maxEventTime: earlier,
    });
    expect(
      (await ctx.mongo.db().collection(old).findOne({}))?.payload.pipelineId,
    ).toBe("first");
    const reindex = await post(ctx.app, "/storage/maintenance/reindex")
      .send({})
      .expect(201);
    expect(reindex.body.indexed).toContain(old);
    expect(
      (await ctx.mongo.db().collection(old).indexes()).map(
        (index) => index.key,
      ),
    ).toContainEqual({
      "payload.normalizedLog.timestamp": -1,
      receivedAt: -1,
      _id: -1,
    });
    await ctx.app.get(JetStreamObservabilityService).sample();
    const metrics = (await get(ctx.app, "/metrics").expect(200)).text;
    expect(metrics).toMatch(/logarys_jetstream_stream_bytes\{.*\} [1-9]/);
    expect(metrics).toMatch(/logarys_jetstream_last_sequence\{.*\} 2/);
    expect(metrics).toMatch(/logarys_jetstream_retained_messages\{.*\} 2/);
    expect(metrics).toMatch(
      /logarys_mongodb_inserted_documents_total\{.*\} [1-9]/,
    );
    expect(metrics).toMatch(
      /logarys_mongodb_write_latency_seconds_count\{.*\} [1-9]/,
    );
    expect(metrics).toMatch(/logarys_storage_replayed_total [1-9]/);
  });
  it("quarantines conflicts without discarding other records or reporting them as replays", async () => {
    const collection = ctx.mongo.db().collection(getTodayDailyCollectionName());
    await collection.createIndex(
      { requestId: 1 },
      { unique: true, sparse: true },
    );
    const initial = {
      eventId: "original",
      message: "accepted",
      requestId: "req-1",
    };
    await publish(initial);
    await settled(1);
    await Promise.all([
      publish({ ...initial, eventId: "other" }),
      publish({ ...initial, message: "different" }),
      publish({ ...initial, eventId: "third", requestId: "req-2" }),
      publish(initial),
    ]);
    await settled(5);
    expect(await collection.countDocuments()).toBe(2);
    const reasons = await ctx.mongo
      .db()
      .collection("logarys_storage_rejections")
      .distinct("reason");
    expect(reasons.sort()).toEqual(["identity_conflict", "unique_constraint"]);
  });
  it("returns null counts and refuses readiness when the consumer disappears", async () => {
    await request(ctx.app.getHttpServer()).get("/livez").expect(200);
    await ctx.nats.deleteStream(ctx.stream);
    const response = await get(ctx.app, "/storage/queue/pending").expect(200);
    expect(response.body).toMatchObject({
      available: false,
      totalPending: null,
      totalAckPending: null,
      totalBacklog: null,
    });
    expect((await get(ctx.app, "/observability/summary")).body.status).toBe(
      "degraded",
    );
    await request(ctx.app.getHttpServer()).get("/readyz").expect(503);
    const metrics = (await get(ctx.app, "/metrics")).text;
    expect(metrics).toContain(
      'logarys_jetstream_observation_success{stream="' +
        ctx.stream +
        '",consumer="' +
        ctx.consumer +
        '"} 0',
    );
  });
  it("reschedules failed retention and reconciles missing collections", async () => {
    const name = createOldCollectionName();
    await ctx.mongo.createCollectionWithDocument(name);
    await ctx.mongo.insertOldCollectionMetadata(name);
    const db = ctx.app.get(MongoDbService).getDb();
    const fail = jest
      .spyOn(db, "dropCollection")
      .mockRejectedValueOnce(new Error("transient"));
    try {
      const result = await post(
        ctx.app,
        "/storage/maintenance/retention/run",
      ).send({});
      expect(result.body.failedCollections).toHaveLength(1);
    } finally {
      fail.mockRestore();
    }
    const registry = ctx.mongo.db().collection("logarys_storage_collections");
    const metadata = await registry.findOne({ name });
    expect(metadata?.status).toBe("error");
    expect(metadata?.retryAt.getTime()).toBeGreaterThan(Date.now());
    await db.dropCollection(name);
    await registry.updateOne({ name }, { $set: { retryAt: new Date(0) } });
    await ctx.app.get(MaintenanceSchedulerService).tick();
    expect((await registry.findOne({ name }))?.status).toBe("dropped");
  });
  it("renews a non-reentrant lease and never releases a successor's lock", async () => {
    const locks = ctx.app.get(MongoLockService);
    const name = "maintenance:test";
    await locks.withLock(name, 1000, async (check) => {
      await wait(1300);
      expect(await locks.acquireLock(name, 1000)).toBeNull();
      await check();
    });
    const first = await locks.acquireLock(name, 1000);
    expect(first).toBeTruthy();
    await locks.releaseLock(first!);
    const second = await locks.acquireLock(name, 1000);
    expect(second).toBeTruthy();
    expect(await locks.releaseLock(first!)).toBe(false);
    expect(await locks.isLocked(name)).toBe(true);
  });
  it("requires explicit pipeline authentication and rejects a missing token", async () => {
    const pipeline = {
      id: "test",
      enabled: true,
      source: "test",
      parser: { type: "raw" },
      publish: { subject: "logs.test" },
    };
    await post(ctx.app, "/pipelines").send(pipeline).expect(400);
    await post(ctx.app, "/pipelines")
      .send({ ...pipeline, security: { mode: "header" } })
      .expect(400);
  });
  it("validates the resulting security mode on a partial update", async () => {
    const pipeline = {
      id: "protected",
      enabled: true,
      source: "protected",
      parser: { type: "raw" },
      publish: { subject: "logs.test" },
      security: { mode: "header", token: "test-only" },
    };
    await post(ctx.app, "/pipelines").send(pipeline).expect(201);
    for (const security of [{}, { mode: "header", token: " " }, null]) {
      await request(ctx.app.getHttpServer())
        .patch("/pipelines/protected")
        .set("Authorization", "Bearer " + process.env.API_TOKEN)
        .send({ security })
        .expect(400);
    }
    const result = await get(ctx.app, "/pipelines/protected").expect(200);
    expect(result.body.security.mode).toBe("header");
  });
  it("records malformed input without copying its body into the quarantine", async () => {
    await ctx.nats.publishRaw(ctx.subject, "not-json-sensitive-marker");
    await settled(1);
    const item = await ctx.mongo
      .db()
      .collection("logarys_storage_rejections")
      .findOne({ reason: "malformed" });
    expect(item).toMatchObject({ stream: ctx.stream, sequence: 1 });
    expect(JSON.stringify(item)).not.toContain("sensitive-marker");
  });
  it("keeps bounds unknown when adopting a populated legacy collection", async () => {
    const today = getTodayDailyCollectionName();
    await ctx.mongo.createCollectionWithDocument(today);
    await publish({ eventId: "added", message: "test" });
    await settled(1);
    const meta = await ctx.mongo
      .db()
      .collection("logarys_storage_collections")
      .findOne({ name: today });
    expect(meta).not.toBeNull();
    expect(meta?.eventBoundsVersion).toBeUndefined();
  });
  it("extends a tracked partition’s event bounds after worker restart", async () => {
    const now = new Date();
    const earlier = new Date(now.getTime() - 4 * 86400000);
    await publish({
      eventId: "before",
      receivedAt: now.toISOString(),
      createdAt: now.toISOString(),
    });
    await settled(1);
    await ctx.app.stop();
    await ctx.app.start();
    await publish({
      eventId: "after",
      receivedAt: now.toISOString(),
      createdAt: earlier.toISOString(),
    });
    await settled(2);
    const meta = await ctx.mongo
      .db()
      .collection("logarys_storage_collections")
      .findOne({ name: getTodayDailyCollectionName() });
    expect(meta).toMatchObject({
      eventBoundsVersion: 1,
      minEventTime: earlier,
      maxEventTime: now,
    });
  });
  it("preserves legacy delivery identity and rejects a nested pipeline override", () => {
    const message = {
      string: () => JSON.stringify({ payload: { pipelineId: "spoof" } }),
      info: {
        stream: "LOGS",
        streamSequence: 9,
        timestampNanos: Date.now() * 1e6,
      },
    } as JsMsg;
    const normalizer = ctx.app.get(LogNormalizerService);
    const first = normalizer.normalize(message);
    expect(first.payload.pipelineId).toBeUndefined();
    expect(first.eventId).toMatch(/^js:LOGS:9:/);
    expect(normalizer.normalize(message)).toEqual(first);
  });
});
