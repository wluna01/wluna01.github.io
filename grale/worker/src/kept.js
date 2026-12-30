// Keeps answers that are the same for everyone, so they are paid for once.

// Returns the kept answer to these questions, or null. Pass the same parts to
// keep() to store one for a month.
export async function find(...parts) {
  return (await caches.default.match(await address(parts))) ?? null;
}

export async function keep(response, ...parts) {
  const copy = new Response(response.body, response);
  copy.headers.set("Cache-Control", "public, max-age=2592000");
  await caches.default.put(await address(parts), copy.clone());
  return copy;
}

async function address(parts) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  return `https://kept.invalid/${[...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("")}`;
}
