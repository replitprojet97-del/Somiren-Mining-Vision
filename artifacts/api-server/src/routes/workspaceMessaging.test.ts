import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";

const testUrl = process.env.TEST_DATABASE_URL;
const localDatabase = (() => {
  if (!testUrl) return false;
  const url = new URL(testUrl);
  return ["localhost", "127.0.0.1", "::1"].includes(url.hostname) && url.pathname === "/postgres";
})();

test("default department messaging, audio and conversation isolation across collaborator roles", {
  skip: !localDatabase && "Requires TEST_DATABASE_URL pointing at a disposable local PostgreSQL cluster",
}, async () => {
  const schema = `messaging_${randomBytes(8).toString("hex")}`;
  const url = new URL(testUrl!);
  url.searchParams.set("options", `-csearch_path=${schema}`);
  const previousUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url.toString();
  const { pool } = await import("@workspace/db");
  let server: ReturnType<ReturnType<typeof express>["listen"]> | undefined;
  try {
    await pool.query(`CREATE SCHEMA "${schema}"`);
    await pool.query(`
      CREATE TABLE collaborators (
        id SERIAL PRIMARY KEY, email TEXT, full_name TEXT, role TEXT, permissions JSONB DEFAULT '[]',
        password_hash TEXT, must_change_password BOOLEAN DEFAULT FALSE, last_login_at TIMESTAMPTZ,
        failed_login_attempts INTEGER DEFAULT 0, locked_until TIMESTAMPTZ, is_active BOOLEAN DEFAULT TRUE,
        profile_photo_asset_id UUID, profile_photo_removed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE collaborator_sessions (
        id SERIAL PRIMARY KEY, collaborator_id INTEGER, token_hash TEXT, expires_at TIMESTAMPTZ,
        last_active_at TIMESTAMPTZ DEFAULT NOW(), browser_name TEXT, os_name TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE workspace_departments (
        id SERIAL PRIMARY KEY, name TEXT, description TEXT DEFAULT '', is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE workspace_conversations (
        id SERIAL PRIMARY KEY, subject TEXT, collaborator_id INTEGER, recipient_department_id INTEGER,
        recipient_name TEXT, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE workspace_messages (
        id SERIAL PRIMARY KEY, conversation_id INTEGER, sender_id INTEGER, body TEXT,
        audio_asset_id UUID, transcript TEXT, translation TEXT, source_language TEXT, target_language TEXT,
        sender_service_name TEXT, sender_service_signature TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE workspace_private_uploads (
        id UUID PRIMARY KEY, uploaded_by_id INTEGER, object_path TEXT, file_name TEXT,
        content_type TEXT, size INTEGER, kind TEXT, status TEXT, purpose TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE workspace_notifications (
        id SERIAL PRIMARY KEY, collaborator_id INTEGER, title TEXT, body TEXT, target_path TEXT, is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE workspace_message_read_cursors (
        collaborator_id INTEGER, conversation_id INTEGER, last_read_message_id INTEGER,
        updated_at TIMESTAMPTZ DEFAULT NOW(), PRIMARY KEY (collaborator_id, conversation_id)
      );
      INSERT INTO collaborators (id, email, full_name, role, permissions, is_active) VALUES
        (1, 'collaborator@example.test', 'Test collaborator', 'COLLABORATOR', '["workspace:read"]', TRUE),
        (2, 'assistant@example.test', 'Test assistant', 'EXECUTIVE_ASSISTANT_STRATEGIC_ADVISOR', '["workspace:read"]', TRUE),
        (3, 'admin@example.test', 'Test admin', 'ADMIN', '["workspace:read","USE_INTERNAL_MESSAGING"]', TRUE),
        (4, 'inactive@example.test', 'Inactive', 'COLLABORATOR', '["workspace:read"]', FALSE),
        (5, 'restricted@example.test', 'No workspace access', 'COLLABORATOR', '[]', TRUE);
      INSERT INTO workspace_departments (id, name, is_active) VALUES
        (1, 'Finance', TRUE), (2, 'Inactive department', FALSE);
    `);
    const tokens = new Map<number, string>();
    for (const id of [1, 2, 3, 4, 5]) {
      const token = randomBytes(32).toString("hex");
      tokens.set(id, token);
      await pool.query(
        "INSERT INTO collaborator_sessions (collaborator_id, token_hash, expires_at) VALUES ($1,$2,NOW() + INTERVAL '1 hour')",
        [id, createHash("sha256").update(token).digest("hex")],
      );
    }
    const [{ default: workspace }, { default: read }, { default: auth }] = await Promise.all([
      import("./workspace"), import("./workspaceMessageRead"), import("./collaboratorAuth"),
    ]);
    const app = express();
    app.use(express.json(), cookieParser());
    app.use((req, _res, next) => {
      req.log = { error() {}, warn() {} } as unknown as typeof req.log;
      next();
    });
    app.use("/api", auth, read, workspace);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const base = `http://127.0.0.1:${address.port}/api`;
    const request = (path: string, id?: number, body?: object) => fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(id ? { Cookie: `somiren_collaborator_session=${tokens.get(id)}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    for (const id of [1, 2]) {
      const recipients = await request("/workspace/message-recipients", id);
      assert.equal(recipients.status, 200);
      assert.deepEqual(await recipients.json(), { departments: [{ id: 1, name: "Finance" }] });
      const me = await (await request("/workspace/me", id)).json() as { permissions: string[] };
      assert.ok(me.permissions.includes("USE_INTERNAL_MESSAGING"));
      const created = await request("/workspace/conversations", id, {
        subject: "Department request", recipientDepartmentId: 1, initialMessage: "Hello Finance",
      });
      assert.equal(created.status, 201);
      const { conversation } = await created.json() as { conversation: { id: number; collaboratorId: number; recipientName: string } };
      assert.equal(conversation.collaboratorId, id);
      assert.equal(conversation.recipientName, "Finance");
      assert.equal((await request(`/workspace/conversations/${conversation.id}/messages`, id === 1 ? 2 : 1)).status, 404);
      assert.equal((await request(`/workspace/conversations/${conversation.id}/messages`, id === 1 ? 2 : 1, { body: "Forbidden" })).status, 404);
      const audioId = `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`;
      await pool.query(`INSERT INTO workspace_private_uploads
        (id, uploaded_by_id, object_path, file_name, content_type, size, kind, status)
        VALUES ($1,$2,$3,'test.webm','audio/webm',10,'audio','complete')`,
        [audioId, id, `test/${id}`]);
      const audio = await request(`/workspace/conversations/${conversation.id}/messages`, id, { audioAssetId: audioId });
      assert.equal(audio.status, 201);
      const thread = await (await request(`/workspace/conversations/${conversation.id}/messages`, id)).json() as { messages: { audioAssetId: string | null }[] };
      assert.equal(thread.messages.length, 2);
      assert.equal(thread.messages[1].audioAssetId, audioId);
      const direction = await request("/workspace/conversations", id, { subject: "To management", initialMessage: "Hello" });
      assert.equal(direction.status, 201);
      assert.equal((await direction.json() as { conversation: { recipientName: string } }).conversation.recipientName, "Direction générale");
      assert.equal((await request("/workspace/conversations", id, { subject: "Unavailable", recipientDepartmentId: 2 })).status, 400);
      assert.equal((await request("/workspace/conversations", id, { subject: "Unknown", recipientDepartmentId: 999 })).status, 400);
      assert.equal((await request("/workspace/conversations", id, { subject: "Direct message", recipientCollaboratorId: 2 })).status, 400);
      assert.equal((await request("/workspace/conversations", id, { subject: "Forged owner", collaboratorId: 2 })).status, 400);
      assert.equal((await request("/workspace/messages/unread-count", id)).status, 200);
    }
    assert.equal((await request("/workspace/conversations")).status, 401);
    assert.equal((await request("/workspace/message-recipients", 4)).status, 401);
    assert.equal((await request("/workspace/message-recipients", 5)).status, 403);
    const notices = await pool.query("SELECT * FROM workspace_notifications WHERE collaborator_id=3");
    assert.equal(notices.rows.length, 6);
    // Permission is computed without modifying pre-existing account records.
    const saved = await pool.query("SELECT permissions FROM collaborators WHERE id=1");
    assert.deepEqual(saved.rows[0].permissions, ["workspace:read"]);
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await pool.end();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  }
});
