// Talking Objects backend (public demo, no login). Each helper session gets a list id + a write key derived from a
// server secret (HMAC), so sessions never see each other. The phone reads with the id only. ElevenLabs key stays here;
// voice needs a valid session and is capped per day (DAILY_CHARS) so the public demo cannot drain the account.
// Voices are always English (language_code "en"; needs a v2.5 model such as eleven_turbo_v2_5, not multilingual_v2).
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3")
const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager")
const crypto = require("crypto")
const s3 = new S3Client({}), sm = new SecretsManagerClient({}), B = process.env.BUCKET
let cfg = null, cfgT = 0
const conf = async () => {
  if (!cfg || Date.now() - cfgT > 300000) { cfg = JSON.parse((await sm.send(new GetSecretValueCommand({ SecretId: process.env.SECRET }))).SecretString); cfgT = Date.now() }
  return cfg
}
const res = (code, body, h = {}) => ({ statusCode: code, headers: { "content-type": "application/json", "cache-control": "no-store", ...h }, body: typeof body === "string" ? body : JSON.stringify(body) })
const ID = /^[a-f0-9]{32}$/
const keyFor = async (id) => crypto.createHmac("sha256", (await conf()).assistantCode).update(id).digest("hex").slice(0, 32)
const owns = async (id, k) => ID.test(id) && typeof k === "string" && k.length === 32 && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(await keyFor(id)))
const get = async (Key) => (await s3.send(new GetObjectCommand({ Bucket: B, Key }))).Body.transformToString()
async function spend(n) {
  const Key = `usage/${new Date().toISOString().slice(0, 10)}.json`
  let used = 0
  try { used = JSON.parse(await get(Key)).chars } catch {}
  if (used + n > Number(process.env.DAILY_CHARS || 20000)) return false
  await s3.send(new PutObjectCommand({ Bucket: B, Key, Body: JSON.stringify({ chars: used + n }) }))
  return true
}
exports.handler = async (e) => {
  const route = e.routeKey, h = e.headers || {}, id = (e.pathParameters || {}).id || "", Key = `lists/${id}.json`
  const body = e.body && e.isBase64Encoded ? Buffer.from(e.body, "base64").toString() : e.body
  try {
    if (route === "POST /voice") {
      const c = await conf()
      if (!c.elevenlabsKey || !c.voiceId) return res(503, { error: "voice-not-configured" })
      const text = JSON.parse(body || "{}").text
      if (typeof text !== "string" || !text.trim() || text.length > 300) return res(400, { error: "bad-text" })
      if (!(await owns(h["x-list-id"] || "", h["x-list-key"]))) return res(401, { error: "bad-session" })
      if (!(await spend(text.length))) return res(429, { error: "daily-limit" })
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(c.voiceId)}?output_format=mp3_44100_64`, {
        method: "POST", headers: { "xi-api-key": c.elevenlabsKey, "content-type": "application/json" },
        body: JSON.stringify({ text, model_id: c.modelId || "eleven_turbo_v2_5", language_code: "en" }),
      })
      if (!r.ok) return res(502, { error: "voice-failed", status: r.status })
      return res(200, { audio: Buffer.from(await r.arrayBuffer()).toString("base64") })
    }
    if (route === "POST /lists") {
      const nid = crypto.randomBytes(16).toString("hex")
      await s3.send(new PutObjectCommand({ Bucket: B, Key: `lists/${nid}.json`, Body: '{"app":"talking-objects","version":2,"createdAt":0,"products":[]}' }))
      return res(201, { id: nid, key: await keyFor(nid) })
    }
    if (!ID.test(id)) return res(404, { error: "not-found" })
    if (route === "GET /lists/{id}") {
      let o
      try { o = await s3.send(new GetObjectCommand({ Bucket: B, Key, IfNoneMatch: h["if-none-match"] })) } catch (err) {
        return err.$metadata && err.$metadata.httpStatusCode === 304 ? { statusCode: 304, headers: { "cache-control": "no-store" } } : res(404, { error: "not-found" })
      }
      return res(200, await o.Body.transformToString(), { etag: o.ETag })
    }
    if (!(await owns(id, h["x-list-key"]))) return res(401, { error: "bad-session" })
    if (route === "PUT /lists/{id}") {
      if (!body || body.length > 5500000) return res(413, { error: "too-large" })
      if (JSON.parse(body).app !== "talking-objects") return res(400, { error: "not-a-list" })
      await s3.send(new PutObjectCommand({ Bucket: B, Key, Body: body }))
      return res(200, {})
    }
    if (route === "DELETE /lists/{id}") { await s3.send(new DeleteObjectCommand({ Bucket: B, Key })); return { statusCode: 204 } }
    return res(404, { error: "not-found" })
  } catch {
    return res(500, { error: "server" })
  }
}
