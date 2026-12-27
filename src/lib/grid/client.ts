import type { GridGraphQLResponse } from "./types";

const CENTRAL_DATA_URL = "https://api-op.grid.gg/central-data/graphql";
const SERIES_STATE_URL = "https://api-op.grid.gg/live-data-feed/series-state/graphql";

export class GridClient {
  constructor(private readonly apiKey: string) {}

  queryCentral<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    return this.post<T>(CENTRAL_DATA_URL, query, variables);
  }

  querySeriesState<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    return this.post<T>(SERIES_STATE_URL, query, variables);
  }

  private async post<T>(url: string, query: string, variables?: Record<string, unknown>): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": this.apiKey,
        },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`GRID request failed with status ${response.status}`);
      }
      const payload = (await response.json()) as GridGraphQLResponse<T>;
      if (payload.errors?.length) {
        throw new Error(payload.errors.map((error) => error.message).join("; "));
      }
      if (!payload.data) throw new Error("GRID response contained no data");
      return payload.data;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function readGridApiKey(): string | null {
  const key = process.env.GRID_API_KEY?.trim();
  return key ? key : null;
}
