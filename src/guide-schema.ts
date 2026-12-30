import { z } from 'zod'

const question = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[^<>\p{C}]+[?？]$/u)
export const guide = z.strictObject({
  schema: z.literal(1),
  revision: z.int().positive(),
  first: z
    .partialRecord(z.enum(['0', '1', '2', '3', '4', '5']), question)
    .refine((v) => Object.keys(v).length > 0),
})
export type Guide = { schema: 1; revision: number; first: Partial<Record<number, string>> }
