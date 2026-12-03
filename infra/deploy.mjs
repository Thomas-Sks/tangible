// Rebuilds the game with the relay URL and publishes it. Same steps the agent ran through the AWS API MCP server.
// Usage: node infra/deploy.mjs            (needs the AWS CLI and a profile allowed to manage the tangible-demo stack)
import { execFileSync } from "node:child_process"
const aws = (...a) => execFileSync("aws", a, { encoding: "utf8" })
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } })
run("node", ["infra/build-template.mjs"])
run("aws", ["cloudformation", "deploy", "--stack-name", "tangible-demo", "--template-file", "infra/dist/template.yaml", "--capabilities", "CAPABILITY_IAM", "--tags", "project=tangible"])
const out = Object.fromEntries(JSON.parse(aws("cloudformation", "describe-stacks", "--stack-name", "tangible-demo", "--query", "Stacks[0].Outputs", "--output", "json")).map((o) => [o.OutputKey, o.OutputValue]))
run("pnpm", ["--filter", "@tangible-app/card-game", "build"], { VITE_SIGNALING_URL: out.SignalingUrl })
run("pnpm", ["--filter", "@tangible-app/talking-objects", "build"], { VITE_TALKING_API: out.TalkingApiUrl })
// Card game at the root, Talking Objects under /talking-objects/.
run("aws", ["s3", "sync", "apps/card-game/dist", `s3://${out.SiteBucket}`, "--delete", "--exclude", "talking-objects/*"])
run("aws", ["s3", "sync", "apps/talking-objects/dist", `s3://${out.SiteBucket}/talking-objects`, "--delete"])
run("aws", ["cloudfront", "create-invalidation", "--distribution-id", out.DistributionId, "--paths", "/*"])
console.log(`\nLive: ${out.SiteUrl} and ${out.SiteUrl}/talking-objects/index.html`)
