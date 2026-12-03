import { readFileSync, writeFileSync } from "node:fs"
import { parseJsonl, toJsonl, type Fixture } from "@tangible/core/testing"

export const readFixture = (path: string): Fixture => parseJsonl(readFileSync(path, "utf8"))
export const writeFixture = (path: string, f: Fixture): void => writeFileSync(path, toJsonl(f))
