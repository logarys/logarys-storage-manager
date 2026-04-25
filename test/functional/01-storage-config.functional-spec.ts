import { get, post, put } from "./helpers/http-test.helper";
import {
  closeFunctionalTestContext,
  createFunctionalTestContext,
  resetFunctionalTestContext,
} from "./helpers/test-suite.helper";

describe("Storage configuration functional tests", () => {
  const context = createFunctionalTestContext("config");

  beforeEach(async () => {
    await resetFunctionalTestContext(context, {
      ingestionEnabled: false,
    });
  });

  afterAll(async () => {
    await closeFunctionalTestContext(context);
  });

  it("should create and return default config", async () => {
    const response = await get(context.app, "/storage/config")
      .expect(200);

    expect(response.body._id).toBe("default");
    expect(response.body.rotation.period).toBe("daily");
    expect(response.body.rotation.dateField).toBe("receivedAt");
  });

  it("should update config with deep merge", async () => {
    const response = await put(context.app, "/storage/config")
      .send({
        rotation: {
          period: "monthly",
        },
        retention: {
          retentionDays: 15,
          runAt: ["03:00"],
        },
        indexes: {
          payload: ["payload.statusCode"],
        },
      })
      .expect(200);

    expect(response.body.rotation.period).toBe("monthly");
    expect(response.body.rotation.dateField).toBe("receivedAt");
    expect(response.body.retention.retentionDays).toBe(15);
    expect(response.body.indexes.payload).toEqual(["payload.statusCode"]);
  });

  it("should reject invalid config", async () => {
    await put(context.app, "/storage/config")
      .send({
        rotation: {
          period: "bad",
        },
      })
      .expect(400);
  });

  it("should reset config", async () => {
    await put(context.app, "/storage/config")
      .send({
        rotation: {
          period: "monthly",
        },
        indexes: {
          payload: ["payload.statusCode"],
        },
      })
      .expect(200);

    const response = await post(context.app, "/storage/config/reset")
      .expect(201);

    expect(response.body.rotation.period).toBe("daily");
    expect(response.body.rotation.dateField).toBe("receivedAt");
    expect(response.body.indexes.payload).toEqual([]);
  });
});
