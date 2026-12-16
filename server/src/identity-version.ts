import type pg from "pg";

/** Identity versions: shared by the identity and band routes so every change to the inputs counts. */
export interface IdentitySnapshot {
  name: string;
  genres: string[];
  grit: number;
  never: string[];
  images: { id: string; credit: string }[];
}

/** JSON with sorted keys: Postgres jsonb does not keep key order, so compare in this form. */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => (a < b ? -1 : 1)))
      : val,
  );
}

type Db = pg.Pool | pg.PoolClient;

export async function snapshotOf(db: Db, band: { id: string }): Promise<IdentitySnapshot> {
  // One after another: a transaction's client runs one query at a time.
  const b = await db.query("SELECT name FROM bands WHERE id = $1", [band.id]);
  const i = await db.query("SELECT genres, grit, never FROM band_identities WHERE band_id = $1", [
    band.id,
  ]);
  const imgs = await db.query(
    "SELECT id, credit FROM band_reference_images WHERE band_id = $1 ORDER BY created_at, id",
    [band.id],
  );
  const row = i.rows[0] as { genres: string[]; grit: number; never: string[] } | undefined;
  return {
    name: (b.rows[0]?.name as string) ?? "",
    genres: row?.genres ?? [],
    grit: row?.grit ?? 3,
    never: row?.never ?? [],
    images: imgs.rows as { id: string; credit: string }[],
  };
}

/**
 * Call inside the band's transaction after any change to the inputs: when the snapshot differs
 * from the last one, it becomes the next version. An unchanged save keeps the version.
 */
export async function commit(client: pg.PoolClient, bandId: string): Promise<number> {
  await client.query("INSERT INTO band_identities (band_id) VALUES ($1) ON CONFLICT DO NOTHING", [
    bandId,
  ]);
  const cur = await client.query(
    "SELECT version FROM band_identities WHERE band_id = $1 FOR UPDATE",
    [bandId],
  );
  const version = cur.rows[0].version as number;
  const snap = await snapshotOf(client, { id: bandId });
  const last = await client.query(
    "SELECT snapshot FROM band_identity_versions WHERE band_id = $1 AND version = $2",
    [bandId, version],
  );
  if (version > 0 && canonical(last.rows[0]?.snapshot) === canonical(snap)) return version;
  const next = version + 1;
  await client.query(
    "INSERT INTO band_identity_versions (band_id, version, snapshot) VALUES ($1, $2, $3)",
    [bandId, next, JSON.stringify(snap)],
  );
  await client.query(
    "UPDATE band_identities SET version = $2, updated_at = now() WHERE band_id = $1",
    [bandId, next],
  );
  return next;
}

export async function inBandTransaction<T>(
  pool: pg.Pool,
  bandId: string,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // One writer per band at a time, so the image count and the version number cannot race.
    await client.query("SELECT 1 FROM bands WHERE id = $1 FOR UPDATE", [bandId]);
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
