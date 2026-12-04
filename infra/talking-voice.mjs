// Talking Objects voice settings, stored in AWS Secrets Manager (never in the code or the browser).
//   node infra/talking-voice.mjs set <elevenlabs-key> <voice-id> [model-id]   -> add or replace the ElevenLabs key and voice
//   node infra/talking-voice.mjs voice <voice-id>                              -> change the voice only
//   node infra/talking-voice.mjs model <model-id>                              -> change the model only (default eleven_turbo_v2_5)
import { execFileSync } from "node:child_process"
const aws = (...a) => execFileSync("aws", a, { encoding: "utf8" }).trim()
const arn = JSON.parse(aws("cloudformation", "describe-stacks", "--stack-name", "tangible-demo", "--query", "Stacks[0].Outputs", "--output", "json")).find((o) => o.OutputKey === "TalkingSecretArn").OutputValue
const current = JSON.parse(aws("secretsmanager", "get-secret-value", "--secret-id", arn, "--query", "SecretString", "--output", "text"))
const [cmd, key, voiceId, modelId] = process.argv.slice(2)
if (cmd === "set" && key && voiceId) {
  const next = { ...current, elevenlabsKey: key, voiceId, modelId: modelId ?? "eleven_turbo_v2_5" }
  aws("secretsmanager", "put-secret-value", "--secret-id", arn, "--secret-string", JSON.stringify(next))
  console.log("ElevenLabs voice configured (takes effect within 5 minutes).")
} else if ((cmd === "model" || cmd === "voice") && key) {
  aws("secretsmanager", "put-secret-value", "--secret-id", arn, "--secret-string", JSON.stringify({ ...current, [cmd === "model" ? "modelId" : "voiceId"]: key }))
  console.log(`${cmd === "model" ? "Model" : "Voice"} set to ${key} (takes effect within 5 minutes).`)
} else { console.error("usage: node infra/talking-voice.mjs set <key> <voice-id> [model] | voice <voice-id> | model <model-id>"); process.exit(2) }
