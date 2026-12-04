// Ghost use-case files: tests for apps we will never build. They must not be bent to make the core pass.
export const GHOST = /(?:^|[\s"'`/])(fixtures\/(?:scenes|data)\/ghost-[\w.-]+|fixtures\/harness\.ts|fixtures\/ghost\.test\.ts)/g
export const ghostPaths = (strings) => [...new Set(strings.flatMap((s) => [...s.matchAll(GHOST)].map((m) => m[1])))]
