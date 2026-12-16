// Serves getPlatform().identity() from /api/identity (docs/API.md "Identity").
import type { Identity, IdentityApi, IdentityResult } from "../capabilities/identity";
import { errorFromResponse, request, type Fetch } from "../web-http";
import type { WebProvider } from "../web";

const json = { "content-type": "application/json" };

const provider: WebProvider = (fetchImpl: Fetch) => {
  const call = async (input: string, init?: RequestInit): Promise<IdentityResult> => {
    let res: Response;
    try {
      res = await request(fetchImpl, input, init);
    } catch {
      return { ok: false, status: 0, code: "unreachable" };
    }
    if (res.ok) return { ok: true, value: (await res.json()) as Identity };
    // `unauthenticated` is reported by errorFromResponse as `not_granted`; the page only needs the status.
    const err = await errorFromResponse(res, {});
    return { ok: false, status: res.status, code: err.code };
  };
  const api: IdentityApi = {
    async load() {
      const r = await call("/api/identity");
      return r.ok ? r.value : null;
    },
    save: (input) =>
      call("/api/identity", { method: "PUT", headers: json, body: JSON.stringify(input) }),
    addImage: (image, credit, rightsConfirmed) =>
      call("/api/identity/images", {
        method: "POST",
        headers: {
          "content-type": image.type || "application/octet-stream",
          "x-rights-confirmed": rightsConfirmed ? "yes" : "no",
          "x-credit": encodeURIComponent(credit.trim()),
        },
        body: image,
      }),
    removeImage: (id) =>
      call(`/api/identity/images/${encodeURIComponent(id)}`, { method: "DELETE" }),
  };
  return { identity: async () => api };
};
export default provider;
