// Read-only verification of the actual deployed JavaScript, not the editor's status.
const origin = 'https://game-organizer-central.lovable.app';
const response = await fetch(`${origin}/auth`, { signal: AbortSignal.timeout(20000) });
if (!response.ok) throw new Error(`Published page HTTP ${response.status}`);
const html = await response.text();
const queue = [...html.matchAll(/(?:src|href)="([^"<>]+\.js(?:\?[^"<>]*)?)"/g)]
  .map((m) => new URL(m[1], origin).href).filter((url) => url.startsWith(`${origin}/`));
const seen = new Set();
let target = false;
let legacy = false;
let targetClient = false;
while (queue.length && seen.size < 60) {
  const url = queue.shift();
  if (seen.has(url)) continue;
  seen.add(url);
  const result = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!result.ok) continue;
  const code = await result.text();
  if (code.includes('owneaksnqdgpilnhjzwp')) {
    target = true;
    if (code.includes('persistSession')) targetClient = true;
  }
  // A historical ranking allowlist may name the test project; only a client is an active connection.
  if (code.includes('iuwgpfhvauyhxfzlxlbu') && code.includes('persistSession')) legacy = true;
  for (const match of code.matchAll(/["']((?:\.{1,2}\/|\/assets\/)[A-Za-z0-9_.\/-]+\.js)["']/g)) {
    const asset = new URL(match[1], url).href;
    if (asset.startsWith(`${origin}/`) && !seen.has(asset)) queue.push(asset);
  }
}
console.log(JSON.stringify({ publishedUrl: origin, status: response.status, checkedModules: seen.size, cloudBackendFound: target, cloudClientFound: targetClient, externalTestClientFound: legacy }));
if (!targetClient || legacy) process.exitCode = 1;
