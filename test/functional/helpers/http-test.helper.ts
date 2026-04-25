import request from "supertest";
import { AppTestHelper } from "./app-test.helper";

function authToken(): string {
  return process.env.API_TOKEN ?? "functional-test-token";
}

export function get(app: AppTestHelper, url: string): request.Test {
  return request(app.getHttpServer())
    .get(url)
    .set("Authorization", `Bearer ${authToken()}`);
}

export function post(app: AppTestHelper, url: string): request.Test {
  return request(app.getHttpServer())
    .post(url)
    .set("Authorization", `Bearer ${authToken()}`);
}

export function put(app: AppTestHelper, url: string): request.Test {
  return request(app.getHttpServer())
    .put(url)
    .set("Authorization", `Bearer ${authToken()}`);
}

export function del(app: AppTestHelper, url: string): request.Test {
  return request(app.getHttpServer())
    .delete(url)
    .set("Authorization", `Bearer ${authToken()}`);
}
