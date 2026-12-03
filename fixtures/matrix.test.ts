import { describe } from "vitest"
import { defineReplayTests } from "./harness.js"
import { matrix } from "./scenes/index.js"

describe("replay matrix (camera x marker layout)", () => { defineReplayTests(matrix) })
