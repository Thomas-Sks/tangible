// Talking Objects backend: ElevenLabs voice for the helper (key in Secrets Manager) and the shared list of one paired phone.
// The helper writes with its code; the phone reads with the 128-bit list id (a bearer secret).
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3")
const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager")
const crypto = require("crypto")
const s3 = new S3Client({}), sm = new SecretsManagerClient({})
let cfg = null, cfgT = 0
const conf = async () => {
  if (!cfg || Date.now() - cfgT > 300000) { cfg = JSON.parse((await sm.send(new GetSecretValueCommand({ SecretId: process.env.SECRET }))).SecretString); cfgT = Date.now() }
  return cfg
}
const res = (code, body) => ({ statusCode: code, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: typeof body === "string" ? body : JSON.stringify(body) })
const authed = async (e) => {
  const c = await conf(), got = Buffer.from((e.headers || {})["x-helper-code"] || ""), want = Buffer.from(c.helperCode || c.assistantCode || "")
  return want.length > 0 && got.length === want.length && crypto.timingSafeEqual(got, want)
}
const B = process.env.BUCKET
exports.handler = async (e) => {
  const route = e.routeKey
  const body = e.body && e.isBase64Encoded ? Buffer.from(e.body, "base64").toString() : e.body
  try {
    if (route === "POST /voice") {
      if (!(await authed(e))) return res(401, { error: "bad-code" })
      const c = await conf()
      if (!c.elevenlabsKey || !c.voiceId) return res(503, { error: "voice-not-configured" })
      const text = JSON.parse(body || "{}").text
      if (typeof text !== "string" || !text.trim() || text.length > 300) return res(400, { error: "bad-text" })
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(c.voiceId)}?output_format=mp3_44100_64`, {
        method: "POST", headers: { "xi-api-key": c.elevenlabsKey, "content-type": "application/json" },
        body: JSON.stringify({ text, model_id: c.modelId || "eleven_multilingual_v2" }),
      })
      if (!r.ok) return res(502, { error: "voice-failed", status: r.status })
      return res(200, { audio: Buffer.from(await r.arrayBuffer()).toString("base64") })
    }
    const id = (e.pathParameters || {}).id || "", Key = `lists/${id}.json`
    if (route !== "POST /lists" && !/^[a-f0-9]{32}$/.test(id)) return res(404, { error: "not-found" })
    if (route === "GET /lists/{id}") {
      let o
      try { o = await s3.send(new GetObjectCommand({ Bucket: B, Key, IfNoneMatch: (e.headers || {})["if-none-match"] })) } catch (err) {
        return err.$metadata && err.$metadata.httpStatusCode === 304 ? { statusCode: 304, headers: { "cache-control": "no-store" } } : res(404, { error: "not-found" })
      }
      return { ...res(200, await o.Body.transformToString()), headers: { "content-type": "application/json", "cache-control": "no-store", etag: o.ETag } }
    }
    if (!(await authed(e))) return res(401, { error: "bad-code" })
    if (route === "POST /lists") {
      const nid = crypto.randomBytes(16).toString("hex")
      await s3.send(new PutObjectCommand({ Bucket: B, Key: `lists/${nid}.json`, Body: '{"app":"talking-objects","version":2,"createdAt":0,"products":[]}', ContentType: "application/json" }))
      return res(201, { id: nid })
    }
    if (route === "PUT /lists/{id}") {
      if (!body || body.length > 5500000) return res(413, { error: "too-large" })
      if (JSON.parse(body).app !== "talking-objects") return res(400, { error: "not-a-list" })
      await s3.send(new PutObjectCommand({ Bucket: B, Key, Body: body, ContentType: "application/json" }))
      return res(200, {})
    }
    if (route === "DELETE /lists/{id}") {
      await s3.send(new DeleteObjectCommand({ Bucket: B, Key }))
      return { statusCode: 204, headers: { "cache-control": "no-store" } }
    }
    return res(404, { error: "not-found" })
  } catch {
    return res(500, { error: "server" })
  }
}
