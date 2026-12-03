import { describe } from "vitest"
import { defineReplayTests } from "./harness.js"
import { ghosts } from "./scenes/index.js"

describe("ghost use cases (apps we will not build; the core must not change for them)", () => { defineReplayTests(ghosts) })
