// Generates the ElevenLabs clips of the app's fixed sentences into public/voice/ (same voice and model as products).
// The key is read from AWS Secrets Manager (stack tangible-demo), never from the code.
// Usage: pnpm --filter @tangible-app/talking-objects voices   (needs the AWS CLI with access to the stack)
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { FIXED_PHRASES, phraseFile } from "../src/phrases.js"

const aws = (...a: string[]) => execFileSync("aws", a, { encoding: "utf8" }).trim()
const outputs = JSON.parse(aws("cloudformation", "describe-stacks", "--stack-name", "tangible-demo", "--query", "Stacks[0].Outputs", "--output", "json")) as { OutputKey: string; OutputValue: string }[]
const arn = outputs.find((o) => o.OutputKey === "TalkingSecretArn")!.OutputValue
const cfg = JSON.parse(aws("secretsmanager", "get-secret-value", "--secret-id", arn, "--query", "SecretString", "--output", "text")) as { elevenlabsKey: string; voiceId: string; modelId?: string }
if (!cfg.elevenlabsKey || !cfg.voiceId) throw new Error("ElevenLabs is not configured in the secret (node infra/talking-voice.mjs set ...)")

const dir = new URL("../public/voice/", import.meta.url)
mkdirSync(dir, { recursive: true })
const files: string[] = []
for (const text of FIXED_PHRASES) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(cfg.voiceId)}?output_format=mp3_44100_64`, {
    method: "POST", headers: { "xi-api-key": cfg.elevenlabsKey, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: cfg.modelId || "eleven_turbo_v2_5", language_code: "en" }),
  })
  if (!r.ok) throw new Error(`ElevenLabs ${r.status} for "${text}"`)
  const f = phraseFile(text)
  writeFileSync(new URL(f, dir), Buffer.from(await r.arrayBuffer()))
  files.push(f)
  console.log(`${f}  "${text}"`)
}
writeFileSync(new URL("manifest.json", dir), JSON.stringify(files, null, 2) + "\n")
console.log(`${files.length} clips written to public/voice/`)
