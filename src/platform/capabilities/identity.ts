// The identity module's part of the platform: getPlatform().identity(), the band's identity and
// reference images (BS-010). Served on the web by web-providers/identity.ts; the Claude artifact
// runtime has no such thing, so it resolves null there (and wherever nobody is signed in).
import type { Capability } from "../types";

export interface IdentityImage {
  id: string;
  credit: string;
  url: string;
}

export interface Identity {
  version: number;
  name: string;
  genres: string[];
  grit: number;
  never: string[];
  images: IdentityImage[];
  limits: { images: number; imageBytes: number };
}

export type IdentityInput = Pick<Identity, "name" | "genres" | "grit" | "never">;

/** A failed call: the HTTP status (0 when the server could not be reached) and the error code. */
export type IdentityResult =
  { ok: true; value: Identity } | { ok: false; status: number; code: string };

export interface IdentityApi {
  /** The identity, or null when there is none to show (not signed in). */
  load(): Promise<Identity | null>;
  save(input: IdentityInput): Promise<IdentityResult>;
  addImage(image: Blob, credit: string, rightsConfirmed: boolean): Promise<IdentityResult>;
  removeImage(id: string): Promise<IdentityResult>;
}

declare module "../types" {
  interface Platform {
    /** The band's identity. */
    identity(): Promise<IdentityApi | null>;
  }
}

/** For unit tests: an identity API that answers from memory. */
export function fakeIdentityApi(start?: Partial<Identity>): IdentityApi {
  let cur: Identity = {
    version: 0,
    name: "",
    genres: [],
    grit: 3,
    never: [],
    images: [],
    limits: { images: 5, imageBytes: 1_500_000 },
    ...start,
  };
  return {
    load: async () => cur,
    save: async (input) => ({
      ok: true,
      value: (cur = { ...cur, ...input, version: cur.version + 1 }),
    }),
    addImage: async (_b, credit) => {
      if (cur.images.length >= cur.limits.images)
        return { ok: false, status: 409, code: "limit_reached" };
      const id = `img${cur.images.length}`;
      cur = {
        ...cur,
        version: cur.version + 1,
        images: [...cur.images, { id, credit, url: `/${id}` }],
      };
      return { ok: true, value: cur };
    },
    removeImage: async (id) => ({
      ok: true,
      value: (cur = {
        ...cur,
        version: cur.version + 1,
        images: cur.images.filter((i) => i.id !== id),
      }),
    }),
  };
}

const identity: Capability<"identity"> = {
  methods: ["identity"],
  fake: { identity: async () => fakeIdentityApi() },
};
export default identity;
