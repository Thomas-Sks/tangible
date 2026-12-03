import { z } from "zod"

/** Schema of the `data` field of each object in this app's registry. */
export const dataSchema = z.object({ label: z.string().min(1) })
export type ItemData = z.infer<typeof dataSchema>
