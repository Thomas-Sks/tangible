// Inlines relay-lambda.js into the CloudFormation template (ZipFile, limit 4096 characters).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
const inline = (file) => {
  // Full-line comments and indentation stay in the source file only (the inline ZipFile is limited to 4096 characters).
  const code = readFileSync(new URL(file, import.meta.url), "utf8").split("\n").filter((l) => !/^\s*\/\//.test(l)).map((l) => l.trimStart()).join("\n")
  if (code.length > 4096) throw new Error(`${file} is ${code.length} chars; ZipFile allows 4096`)
  return code.trimEnd().split("\n").map((l) => `          ${l}`).join("\n")
}
const out = readFileSync(new URL("./template.src.yaml", import.meta.url), "utf8").replace("__LAMBDA__", inline("./relay-lambda.js")).replace("__TALKING__", inline("./talking-lambda.js"))
const dir = process.argv[2] ?? new URL("./dist/", import.meta.url).pathname
mkdirSync(dir, { recursive: true })
writeFileSync(`${dir}/template.yaml`, out)
console.log(`wrote ${dir}/template.yaml`)
