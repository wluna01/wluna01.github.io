// Keeps answers that are the same for everyone, so they are paid for once.
// This is a small database rather than Cloudflare's cache, because the cache
// only works on a custom domain.

import { DurableObject } from "cloudflare:workers";

const MONTH = 30 * 24 * 60 * 60 * 1000;

export class Kept extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS answers (question TEXT PRIMARY KEY, type TEXT, body BLOB, created INTEGER)");
  }

  read(question) {
    return this.sql.exec("SELECT type, body FROM answers WHERE question = ? AND created > ?", question, Date.now() - MONTH).toArray()[0] ?? null;
  }

  write(question, type, body) {
    this.sql.exec("DELETE FROM answers WHERE created < ?", Date.now() - MONTH);
    this.sql.exec("INSERT OR REPLACE INTO answers VALUES (?, ?, ?, ?)", question, type, body, Date.now());
  }
}

const store = env => env.KEPT.get(env.KEPT.idFromName("all"));
const respond = ({ type, body }) => new Response(body, { headers: { "Content-Type": type } });

// Answers from the store, or runs `answer`, which returns { type, body }, and
// keeps what it says for a month.
export async function keep(env, parts, answer) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  const question = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  const kept = await store(env).read(question);
  if (kept) return respond(kept);
  const fresh = await answer();
  await store(env).write(question, fresh.type, fresh.body);
  return respond(fresh);
}
