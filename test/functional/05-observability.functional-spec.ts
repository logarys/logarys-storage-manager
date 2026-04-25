import request from "supertest";
import {
  closeFunctionalTestContext,
  createFunctionalTestContext,
  resetFunctionalTestContext,
} from "./helpers/test-suite.helper";

describe("Observability functional tests", () => {
  const context = createFunctionalTestContext("observability");

  beforeEach(async () => {
    await resetFunctionalTestContext(context, {
      ingestionEnabled: false,
    });
  });

  afterAll(async () => {
    await closeFunctionalTestContext(context);
  });

  it("should expose observability endpoints and metrics", async () => {
    await request(context.app.getHttpServer())
      .get("/observability/health")
      .expect(200);

    await request(context.app.getHttpServer())
      .get("/observability/summary")
      .expect(200);

    await request(context.app.getHttpServer())
      .get("/observability/jetstream")
      .expect(200);

    await request(context.app.getHttpServer())
      .get("/observability/mongodb")
      .expect(200);

    await request(context.app.getHttpServer())
      .get("/observability/storage")
      .expect(200);

    await request(context.app.getHttpServer())
      .get("/observability/maintenance")
      .expect(200);

    const metrics = await request(context.app.getHttpServer())
      .get("/metrics")
      .expect(200);

    expect(metrics.text).toContain("logarys_jetstream_pending_messages");
  });
});
