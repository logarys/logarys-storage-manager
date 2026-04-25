import request from "supertest";
import {
  closeFunctionalTestContext,
  createFunctionalTestContext,
  resetFunctionalTestContext,
} from "./helpers/test-suite.helper";
import { get } from "./helpers/http-test.helper";

describe("API token security functional tests", () => {
  const context = createFunctionalTestContext("security");

  beforeEach(async () => {
    await resetFunctionalTestContext(context, {
      ingestionEnabled: false,
    });
  });

  afterAll(async () => {
    await closeFunctionalTestContext(context);
  });

  it("should reject requests without bearer token", async () => {
    await request(context.app.getHttpServer()).get("/storage/config").expect(401);
  });

  it("should reject requests with invalid bearer token", async () => {
    await request(context.app.getHttpServer())
      .get("/storage/config")
      .set("Authorization", "Bearer invalid-token")
      .expect(401);
  });

  it("should accept requests with valid bearer token", async () => {
    await get(context.app, "/storage/config").expect(200);
  });
});
