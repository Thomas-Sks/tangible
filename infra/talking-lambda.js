// Talking Objects backend: ElevenLabs voice for the assistant (key in Secrets Manager) and one-time kits (15 min).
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
  const c = await conf(), got = Buffer.from((e.headers || {})["x-assistant-code"] || ""), want = Buffer.from(c.assistantCode || "")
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
    if (route === "POST /kits") {
      if (!(await authed(e))) return res(401, { error: "bad-code" })
      if (!body || body.length > 5500000) return res(413, { error: "too-large" })
      const kit = JSON.parse(body)
      if (kit.app !== "talking-objects") return res(400, { error: "not-a-kit" })
      const id = crypto.randomBytes(16).toString("hex")
      await s3.send(new PutObjectCommand({ Bucket: B, Key: `kits/${id}.json`, Body: body, ContentType: "application/json" }))
      return res(201, { id, expiresInS: 900 })
    }
    if (route === "GET /kits/{id}") {
      const id = (e.pathParameters || {}).id || ""
      if (!/^[a-f0-9]{32}$/.test(id)) return res(404, { error: "not-found" })
      const Key = `kits/${id}.json`
      let o
      try { o = await s3.send(new GetObjectCommand({ Bucket: B, Key })) } catch { return res(404, { error: "not-found" }) }
      const text = await o.Body.transformToString()
      await s3.send(new DeleteObjectCommand({ Bucket: B, Key })) // one-time
      if (Date.now() - new Date(o.LastModified).getTime() > 900000) return res(410, { error: "expired" })
      return res(200, text)
    }
    return res(404, { error: "not-found" })
  } catch {
    return res(500, { error: "server" })
  }
}
