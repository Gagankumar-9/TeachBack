export * from "./domain";

export interface HealthCheckResponse {
  status: "ok";
  app: "TeachBack";
  version: "0.1.0";
}
