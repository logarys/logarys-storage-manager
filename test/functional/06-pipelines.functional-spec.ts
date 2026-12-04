import request from "supertest";
import { del, get, post, put } from "./helpers/http-test.helper";
import {
  closeFunctionalTestContext,
  createFunctionalTestContext,
  resetFunctionalTestContext,
} from "./helpers/test-suite.helper";

const pipeline = {
  id: "php-app",
  source: "php-app",
  enabled: true,
  parser: {
    type: "raw",
  },
  publish: {
    subject: "logs.php.normalized",
  },
  security: {
    mode: "none",
  },
};

describe("Pipeline configuration functional tests", () => {
  const context = createFunctionalTestContext("pipelines");

  beforeEach(async () => {
    await resetFunctionalTestContext(context, {
      ingestionEnabled: false,
    });
  });

  afterAll(async () => {
    await closeFunctionalTestContext(context);
  });

  it("should protect pipeline CRUD routes with API token", async () => {
    await request(context.app.getHttpServer()).get("/pipelines").expect(401);
  });

  it("should create, list, update, disable, enable and delete pipelines", async () => {
    const created = await post(context.app, "/pipelines").send(pipeline).expect(201);

    expect(created.body.id).toBe("php-app");
    expect(created.body.source).toBe("php-app");

    const listed = await get(context.app, "/pipelines").expect(200);
    expect(listed.body).toHaveLength(1);
    expect(listed.body[0].id).toBe("php-app");

    const updated = await put(context.app, "/pipelines/php-app")
      .send({
        ...pipeline,
        publish: {
          subject: "logs.php.updated",
        },
      })
      .expect(200);

    expect(updated.body.publish.subject).toBe("logs.php.updated");

    const disabled = await post(context.app, "/pipelines/php-app/disable").expect(201);
    expect(disabled.body.enabled).toBe(false);

    const enabled = await post(context.app, "/pipelines/php-app/enable").expect(201);
    expect(enabled.body.enabled).toBe(true);

    const collection = context.mongo.db().collection("pipelines");
    const persisted = await collection.findOne({ id: "php-app" });
    expect(persisted?.source).toBe("php-app");
    expect(persisted?.publish.subject).toBe("logs.php.updated");

    await del(context.app, "/pipelines/php-app").expect(200);

    const count = await collection.countDocuments({ id: "php-app" });
    expect(count).toBe(0);
  });

  it("should persist Loki pipelines using the ingestor contract", async () => {
    const created = await post(context.app, "/pipelines")
      .send({ ...pipeline, parser: { type: "loki" } }).expect(201);
    expect(created.body.parser.type).toBe("loki");
    const fetched = await get(context.app, "/pipelines/php-app").expect(200);
    expect(fetched.body.parser.type).toBe("loki");
  });

  it("should expose configs/pipelines aliases for ingestor compatibility", async () => {
    await post(context.app, "/configs/pipelines").send(pipeline).expect(201);

    const listed = await get(context.app, "/configs/pipelines").expect(200);
    expect(listed.body[0].id).toBe("php-app");
  });
});
