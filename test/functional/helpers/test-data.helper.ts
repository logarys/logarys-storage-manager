export function getTodayDailyCollectionName(prefix = "logs"): string {
  const now = new Date();
  return `${prefix}_${now.getUTCFullYear()}_${String(now.getUTCMonth() + 1).padStart(2, "0")}_${String(now.getUTCDate()).padStart(2, "0")}`;
}
export function createOldCollectionName(prefix = "logs"): string {
  return `${prefix}_2000_01_01`;
}
export function createLogPayload(index: number): Record<string, unknown> {
  const statusCodes = [200, 201, 400, 404, 500];
  return {
    eventId: `evt_functional_${Date.now()}_${index}`,
    tenantId: "locafire",
    app: "booking-api",
    service: "reservation",
    source: "functional-test",
    level: index % 5 === 0 ? "error" : "info",
    message: "Functional test log",
    createdAt: new Date().toISOString(),
    traceId: `trace_${index}`,
    requestId: `req_${index}`,
    payload: {
      statusCode: statusCodes[index % statusCodes.length],
      route: index % 2 === 0 ? "/api/products" : "/api/payment",
      durationMs: index * 10,
      customer: { id: index, email: `customer-${index}@example.test` },
    },
  };
}
