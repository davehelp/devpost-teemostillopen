// Client-side helpers for the optional judge access code (official GRID dataset on the public deployment).

export const JUDGE_STORAGE_KEY = "tso_judge_code";

/** Reads ?judge= from the URL, stores it in sessionStorage and removes it from the address bar. Returns the stored code. */
export function consumeJudgeCodeFromUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get("judge")?.trim() ?? "";
    if (fromUrl) {
      window.sessionStorage.setItem(JUDGE_STORAGE_KEY, fromUrl);
      url.searchParams.delete("judge");
      const search = url.searchParams.toString();
      window.history.replaceState(window.history.state, "", url.pathname + (search ? "?" + search : "") + url.hash);
    }
    return window.sessionStorage.getItem(JUDGE_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function storeJudgeCode(code: string): void {
  try {
    if (code.trim()) window.sessionStorage.setItem(JUDGE_STORAGE_KEY, code.trim());
    else window.sessionStorage.removeItem(JUDGE_STORAGE_KEY);
  } catch {
    // sessionStorage unavailable (private mode restrictions): the code simply won't persist.
  }
}

export function judgeHeaders(code: string): Record<string, string> | undefined {
  return code ? { "x-judge-code": code } : undefined;
}

/** fetch() that attaches the stored judge code as the x-judge-code header when present. */
export function gridFetch(input: string, code: string, init?: RequestInit): Promise<Response> {
  const headers = judgeHeaders(code);
  return fetch(input, headers ? { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...headers } } : init);
}
