// Inlines relay-lambda.js into the CloudFormation template (ZipFile, limit 4096 characters).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
const code = readFileSync(new URL("./relay-lambda.js", import.meta.url), "utf8")
if (code.length > 4096) throw new Error(`relay-lambda.js is ${code.length} chars; ZipFile allows 4096`)
const indented = code.trimEnd().split("\n").map((l) => `          ${l}`).join("\n")
const out = readFileSync(new URL("./template.src.yaml", import.meta.url), "utf8").replace("__LAMBDA__", indented)
const dir = process.argv[2] ?? new URL("./dist/", import.meta.url).pathname
mkdirSync(dir, { recursive: true })
writeFileSync(`${dir}/template.yaml`, out)
console.log(`wrote ${dir}/template.yaml`)
