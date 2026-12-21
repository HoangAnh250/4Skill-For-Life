import createClient from "openapi-fetch";
import type { paths } from "./schema";

export function createLearningClient(baseUrl = "/api/v1") {
  return createClient<paths>({ baseUrl, credentials: "include" });
}
