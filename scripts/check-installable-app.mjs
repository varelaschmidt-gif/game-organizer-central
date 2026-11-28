const origin = 'https://game-organizer-central.lovable.app';
const manifestResponse = await fetch(`${origin}/manifest.webmanifest`, { signal: AbortSignal.timeout(15000) });
if (!manifestResponse.ok) throw new Error(`Manifest HTTP ${manifestResponse.status}`);
const manifest = await manifestResponse.json();
const icons = await Promise.all((manifest.icons ?? []).map(async (icon) => {
  const response = await fetch(new URL(icon.src, origin), { signal: AbortSignal.timeout(15000) });
  const bytes = new Uint8Array(await response.arrayBuffer());
  const png = bytes.length > 8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  return { path: icon.src, status: response.status, validPng: png, sizes: icon.sizes };
}));
console.log(JSON.stringify({ name: manifest.name, display: manifest.display, startUrl: manifest.start_url, scope: manifest.scope, icons }));
if (!['fullscreen','standalone'].includes(manifest.display) || !icons.length || icons.some((i)=>i.status!==200||!i.validPng)) process.exitCode=1;
