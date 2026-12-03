// Talking Objects voice settings, stored in AWS Secrets Manager (never in the code or the browser).
//   node infra/talking-voice.mjs set <elevenlabs-key> <voice-id> [model-id]   -> add or replace the ElevenLabs key and voice
//   node infra/talking-voice.mjs code                                         -> print the assistant access code
import { execFileSync } from "node:child_process"
const aws = (...a) => execFileSync("aws", a, { encoding: "utf8" }).trim()
const arn = JSON.parse(aws("cloudformation", "describe-stacks", "--stack-name", "tangible-demo", "--query", "Stacks[0].Outputs", "--output", "json")).find((o) => o.OutputKey === "TalkingSecretArn").OutputValue
const current = JSON.parse(aws("secretsmanager", "get-secret-value", "--secret-id", arn, "--query", "SecretString", "--output", "text"))
const [cmd, key, voiceId, modelId] = process.argv.slice(2)
if (cmd === "code") console.log(current.assistantCode)
else if (cmd === "set" && key && voiceId) {
  const next = { ...current, elevenlabsKey: key, voiceId, modelId: modelId ?? current.modelId ?? "eleven_multilingual_v2" }
  aws("secretsmanager", "put-secret-value", "--secret-id", arn, "--secret-string", JSON.stringify(next))
  console.log("ElevenLabs voice configured (takes effect within 5 minutes).")
} else { console.error("usage: node infra/talking-voice.mjs set <key> <voice-id> [model] | code"); process.exit(2) }
