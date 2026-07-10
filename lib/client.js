// THE import for UI code. Never import lib/api.js or lib/mock-client.js directly.
//   import { client } from "@/lib/client";
//   const { results } = await client.orders.list({ status: "to_confirm" });
// `client` is the live Django client or the in-memory mock, chosen by
// NEXT_PUBLIC_DATA_SOURCE (see lib/data-source.js). Both expose the same
// interface, so switching is invisible to components.
import { isMock, DATA_SOURCE } from "./data-source";
import { api } from "./api";
import { mockApi } from "./mock-client";

export const client = isMock ? mockApi : api;
export { DATA_SOURCE, isMock };
