// Runs the phone pairing E2E against the deployed site and the AWS relay (no local servers).
import { defineConfig } from "@playwright/test"
import base from "./playwright.config.js"

const { webServer: _local, ...rest } = base
void _local
export default defineConfig({ ...rest, testMatch: /phone\.spec\.ts/, use: { ...base.use, baseURL: process.env.LIVE_URL ?? "https://djgptdc7lb9td.cloudfront.net" } })
