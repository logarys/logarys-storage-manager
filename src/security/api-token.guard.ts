import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "crypto";
import type { Request } from "express";

@Injectable()
export class ApiTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    if (this.isPublicRoute(request)) {
      return true;
    }

    const expectedToken = process.env.API_TOKEN;

    if (!expectedToken) {
      throw new UnauthorizedException("API_TOKEN is not configured");
    }

    const authorization = request.headers.authorization;

    if (!authorization) {
      throw new UnauthorizedException("Missing Authorization header");
    }

    const [scheme, token] = authorization.split(" ");

    if (scheme !== "Bearer" || !token) {
      throw new UnauthorizedException("Invalid Authorization header");
    }

    const metricsToken = process.env.METRICS_TOKEN;
    if (
      request.method === "GET" &&
      request.path === "/metrics" &&
      metricsToken &&
      this.tokenEquals(token, metricsToken)
    )
      return true;
    if (!this.tokenEquals(token, expectedToken)) {
      throw new UnauthorizedException("Invalid API token");
    }

    return true;
  }

  private isPublicRoute(request: Request): boolean {
    if (
      request.method === "GET" &&
      ["/livez", "/readyz"].includes(request.path)
    )
      return true;
    if (process.env.PUBLIC_METRICS === "true" && request.path === "/metrics") {
      return true;
    }

    return false;
  }

  private tokenEquals(receivedToken: string, expectedToken: string): boolean {
    const received = Buffer.from(receivedToken);
    const expected = Buffer.from(expectedToken);

    if (received.length !== expected.length) {
      return false;
    }

    return timingSafeEqual(received, expected);
  }
}
