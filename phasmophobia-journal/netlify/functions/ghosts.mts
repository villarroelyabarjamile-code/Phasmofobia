import type { Config, Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";

interface GhostRecord {
  id: string;
  name: string;
  evidences: string[];
  sanity: string;
  speed: string;
  notes: string;
  tags: string[];
  updatedAt: string | null;
}

const db = getDatabase();

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed)
        ? parsed.map((item) => String(item).trim()).filter(Boolean)
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

function rowToGhost(row: Record<string, unknown>): GhostRecord {
  return {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    evidences: parseJsonArray(row.evidences),
    sanity: typeof row.sanity === "string" ? row.sanity : "",
    speed: typeof row.speed === "string" ? row.speed : "",
    notes: typeof row.notes === "string" ? row.notes : "",
    tags: parseJsonArray(row.tags),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : null
  };
}

function sanitizePayload(body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const primaryNotes = typeof body.notes === "string" ? body.notes.trim() : "";
  const legacyHunt = typeof body.huntNotes === "string" ? body.huntNotes.trim() : "";
  const notes = [primaryNotes, legacyHunt].filter(Boolean).join("\n\n");

  return {
    name,
    evidences: parseJsonArray(body.evidences),
    sanity: typeof body.sanity === "string" ? body.sanity.trim() : "",
    speed: typeof body.speed === "string" ? body.speed.trim() : "",
    notes,
    tags: parseJsonArray(body.tags)
  };
}

function makeGhostId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "ghost";
  return `custom-${slug}-${crypto.randomUUID().slice(0, 8)}`;
}

export default async (req: Request, context: Context) => {
  try {
    const id = context.params?.id;

    if (req.method === "GET") {
      const rows = await db.sql`
        SELECT id, name, evidences, sanity, speed, notes, tags, updated_at
        FROM ghosts
        ORDER BY name ASC
      `;
      return Response.json(rows.map(rowToGhost), {
        headers: { "Cache-Control": "no-store" }
      });
    }

    if (req.method === "POST") {
      const body = (await req.json()) as Record<string, unknown>;

      if (body.action === "import" && Array.isArray(body.ghosts)) {
        const sanitizedList = body.ghosts
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item) => {
            const clean = sanitizePayload(item);
            if (!clean.name) return null;
            return {
              id:
                typeof item.id === "string" && item.id.trim()
                  ? item.id.trim()
                  : makeGhostId(clean.name),
              ...clean,
              updatedAt:
                typeof item.updatedAt === "string" && item.updatedAt
                  ? item.updatedAt
                  : null
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        if (sanitizedList.length === 0) {
          return Response.json({ error: "No valid ghosts to import" }, { status: 400 });
        }

        const client = await db.pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("DELETE FROM ghosts");
          for (const g of sanitizedList) {
            await client.query(
              `INSERT INTO ghosts (id, name, evidences, sanity, speed, notes, tags, updated_at)
               VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7::jsonb, $8)
               ON CONFLICT (id) DO UPDATE SET
                 name = EXCLUDED.name,
                 evidences = EXCLUDED.evidences,
                 sanity = EXCLUDED.sanity,
                 speed = EXCLUDED.speed,
                 notes = EXCLUDED.notes,
                 tags = EXCLUDED.tags,
                 updated_at = EXCLUDED.updated_at`,
              [
                g.id,
                g.name,
                JSON.stringify(g.evidences),
                g.sanity,
                g.speed,
                g.notes,
                JSON.stringify(g.tags),
                g.updatedAt
              ]
            );
          }
          await client.query("COMMIT");
        } catch (err) {
          await client.query("ROLLBACK");
          throw err;
        } finally {
          client.release();
        }

        const rows = await db.sql`
          SELECT id, name, evidences, sanity, speed, notes, tags, updated_at
          FROM ghosts
          ORDER BY name ASC
        `;
        return Response.json(rows.map(rowToGhost));
      }

      const payload = sanitizePayload(body);
      if (!payload.name) {
        return Response.json({ error: "El nombre es obligatorio" }, { status: 400 });
      }

      const newId = makeGhostId(payload.name);
      const [created] = await db.sql`
        INSERT INTO ghosts (id, name, evidences, sanity, speed, notes, tags, updated_at)
        VALUES (
          ${newId},
          ${payload.name},
          ${JSON.stringify(payload.evidences)}::jsonb,
          ${payload.sanity},
          ${payload.speed},
          ${payload.notes},
          ${JSON.stringify(payload.tags)}::jsonb,
          NOW()
        )
        RETURNING id, name, evidences, sanity, speed, notes, tags, updated_at
      `;
      return Response.json(rowToGhost(created), { status: 201 });
    }

    if (req.method === "PUT") {
      if (!id) {
        return Response.json({ error: "Falta el ID del fantasma" }, { status: 400 });
      }
      const body = (await req.json()) as Record<string, unknown>;
      const payload = sanitizePayload(body);
      if (!payload.name) {
        return Response.json({ error: "El nombre es obligatorio" }, { status: 400 });
      }

      const [updated] = await db.sql`
        UPDATE ghosts
        SET
          name = ${payload.name},
          evidences = ${JSON.stringify(payload.evidences)}::jsonb,
          sanity = ${payload.sanity},
          speed = ${payload.speed},
          notes = ${payload.notes},
          tags = ${JSON.stringify(payload.tags)}::jsonb,
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING id, name, evidences, sanity, speed, notes, tags, updated_at
      `;

      if (!updated) {
        return Response.json({ error: "Fantasma no encontrado" }, { status: 404 });
      }
      return Response.json(rowToGhost(updated));
    }

    if (req.method === "DELETE") {
      if (!id) {
        return Response.json({ error: "Falta el ID del fantasma" }, { status: 400 });
      }
      const [deleted] = await db.sql`
        DELETE FROM ghosts
        WHERE id = ${id}
        RETURNING id
      `;
      if (!deleted) {
        return Response.json({ error: "Fantasma no encontrado" }, { status: 404 });
      }
      return Response.json({ ok: true, id: String(deleted.id) });
    }

    return new Response("Method not allowed", { status: 405 });
  } catch (err) {
    console.error("Error in /api/ghosts:", err);
    return Response.json(
      { error: "Error conectando con la base de datos en la nube" },
      { status: 500 }
    );
  }
};

export const config: Config = {
  path: ["/api/ghosts", "/api/ghosts/:id"],
  method: ["GET", "POST", "PUT", "DELETE"]
};
