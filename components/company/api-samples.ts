import type { CodeSample } from './code-block';

/** Mock API code samples (untranslated by design). Base URL is illustrative for the Phase 1 preview. */
export const API_BASE = 'https://api.vinomai.com/v1';

export const authSamples: CodeSample[] = [
  { lang: 'bash', label: 'cURL', code: `curl ${API_BASE}/credits \\
  -H "Authorization: Bearer $VINOM_API_KEY"` },
  { lang: 'js', label: 'JavaScript', code: `const res = await fetch('${API_BASE}/credits', {
  headers: { Authorization: \`Bearer \${process.env.VINOM_API_KEY}\` },
});
console.log(await res.json()); // { balance: 1180, held: 20 }` },
  { lang: 'python', label: 'Python', code: `import os, requests

res = requests.get(
    "${API_BASE}/credits",
    headers={"Authorization": f"Bearer {os.environ['VINOM_API_KEY']}"},
)
print(res.json())  # {'balance': 1180, 'held': 20}` },
];

export const createSamples: CodeSample[] = [
  { lang: 'bash', label: 'cURL', code: `curl ${API_BASE}/generations \\
  -H "Authorization: Bearer $VINOM_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: 6f1c2a90-launch-teaser" \\
  -d '{
    "tool": "video.create",
    "model": "seedance-1-lite",
    "prompt": "Slow dolly-in on a perfume bottle on wet black stone, warm rim light",
    "params": { "duration": 5, "aspect": "9:16", "resolution": "1080p" },
    "webhook_url": "https://example.com/hooks/vinom"
  }'` },
  { lang: 'js', label: 'JavaScript', code: `const res = await fetch('${API_BASE}/generations', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${process.env.VINOM_API_KEY}\`,
    'Content-Type': 'application/json',
    'Idempotency-Key': crypto.randomUUID(),
  },
  body: JSON.stringify({
    tool: 'video.create',
    model: 'seedance-1-lite',
    prompt: 'Slow dolly-in on a perfume bottle on wet black stone, warm rim light',
    params: { duration: 5, aspect: '9:16', resolution: '1080p' },
    webhook_url: 'https://example.com/hooks/vinom',
  }),
});
const generation = await res.json();
console.log(generation.id, generation.status); // "gen_8Kq2…" "queued"` },
  { lang: 'python', label: 'Python', code: `import os, uuid, requests

res = requests.post(
    "${API_BASE}/generations",
    headers={
        "Authorization": f"Bearer {os.environ['VINOM_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "tool": "video.create",
        "model": "seedance-1-lite",
        "prompt": "Slow dolly-in on a perfume bottle on wet black stone, warm rim light",
        "params": {"duration": 5, "aspect": "9:16", "resolution": "1080p"},
        "webhook_url": "https://example.com/hooks/vinom",
    },
)
generation = res.json()
print(generation["id"], generation["status"])  # gen_8Kq2… queued` },
];

export const createResponse: CodeSample[] = [{ lang: 'json', label: '201 Created', code: `{
  "id": "gen_8Kq2mZ4tWc",
  "object": "generation",
  "status": "queued",
  "tool": "video.create",
  "model": "seedance-1-lite",
  "cost": { "credits": 40, "status": "reserved" },
  "created_at": "2026-12-18T09:41:07Z"
}` }];

export const getSamples: CodeSample[] = [
  { lang: 'bash', label: 'cURL', code: `curl ${API_BASE}/generations/gen_8Kq2mZ4tWc \\
  -H "Authorization: Bearer $VINOM_API_KEY"` },
  { lang: 'js', label: 'JavaScript', code: `async function waitFor(id) {
  while (true) {
    const res = await fetch(\`${API_BASE}/generations/\${id}\`, {
      headers: { Authorization: \`Bearer \${process.env.VINOM_API_KEY}\` },
    });
    const g = await res.json();
    if (g.status === 'succeeded' || g.status === 'failed') return g;
    await new Promise((r) => setTimeout(r, 3000)); // prefer webhooks in production
  }
}` },
  { lang: 'python', label: 'Python', code: `import os, time, requests

def wait_for(gen_id):
    while True:
        g = requests.get(
            f"${API_BASE}/generations/{gen_id}",
            headers={"Authorization": f"Bearer {os.environ['VINOM_API_KEY']}"},
        ).json()
        if g["status"] in ("succeeded", "failed"):
            return g
        time.sleep(3)  # prefer webhooks in production` },
];

export const getResponse: CodeSample[] = [{ lang: 'json', label: '200 OK', code: `{
  "id": "gen_8Kq2mZ4tWc",
  "status": "succeeded",
  "progress": 100,
  "outputs": [
    {
      "type": "video",
      "url": "https://cdn.vinomai.com/o/gen_8Kq2mZ4tWc/0.mp4",
      "width": 1080, "height": 1920, "duration": 5
    }
  ],
  "cost": { "credits": 40, "status": "captured" }
}` }];

export const webhookSamples: CodeSample[] = [
  { lang: 'json', label: 'Payload', code: `POST https://example.com/hooks/vinom
X-Vinom-Event: generation.failed
X-Vinom-Signature: t=1766050867,v1=5f0c9e…

{
  "event": "generation.failed",
  "data": {
    "id": "gen_8Kq2mZ4tWc",
    "status": "failed",
    "error": { "code": "provider_timeout" },
    "cost": { "credits": 40, "status": "refunded" }
  }
}` },
  { lang: 'js', label: 'Verify (Node)', code: `import crypto from 'node:crypto';

export function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  const expected = crypto.createHmac('sha256', secret).update(\`\${t}.\${rawBody}\`).digest('hex');
  const fresh = Math.abs(Date.now() / 1000 - Number(t)) < 300;
  return fresh && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
}` },
];

export const creditsSamples: CodeSample[] = [
  { lang: 'json', label: 'GET /v1/credits', code: `{
  "balance": 1180,
  "held": 40,
  "plan": "pro",
  "renews_at": "2027-01-12T00:00:00Z"
}` },
  { lang: 'json', label: '402 Payment Required', code: `{
  "error": {
    "code": "insufficient_credits",
    "message": "This generation needs 40 credits; you have 12.",
    "needed": 40,
    "balance": 12
  }
}` },
];

export const rateLimitSamples: CodeSample[] = [{ lang: 'http', label: 'Headers', code: `HTTP/1.1 429 Too Many Requests
X-RateLimit-Limit: 120
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1766050920
Retry-After: 18` }];
