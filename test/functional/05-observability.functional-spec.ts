import { get } from "./helpers/http-test.helper";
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
    await get(context.app, "/observability/health")
      .expect(200);

    await get(context.app, "/observability/summary")
      .expect(200);

    await get(context.app, "/observability/jetstream")
      .expect(200);

    await get(context.app, "/observability/mongodb")
      .expect(200);

    await get(context.app, "/observability/storage")
      .expect(200);

    await get(context.app, "/observability/maintenance")
      .expect(200);

    const metrics = await get(context.app, "/metrics")
      .expect(200);

    expect(metrics.text).toContain("logarys_jetstream_pending_messages");
  });
});
