import { z } from 'zod';

export const productInputSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,80}$/).optional(),
  category_id: z.enum(['templates', 'formations', 'saas', 'packs']),
  name: z.string().min(2).max(140),
  tagline: z.string().max(200).default(''),
  description: z.string().max(50_000).default(''),
  price_cents: z.number().int().min(0).max(10_000_000),
  currency: z.string().length(3).default('EUR'),
  version: z.string().max(20).default('1.0.0'),
  file_r2_key: z.string().max(500).nullable().optional(),
  file_size_bytes: z.number().int().positive().nullable().optional(),
  file_format: z.string().max(20).nullable().optional(),
  preview_r2_key: z.string().max(500).nullable().optional(),
  gallery: z.array(z.string().max(500)).max(8).default([]),
  status: z.enum(['draft', 'active', 'disabled']).default('draft'),
});

export const orderInputSchema = z.object({
  customer: z.object({
    name: z.string().min(1).max(120),
    email: z.string().email().max(200),
  }),
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.number().int().min(1).max(10).default(1),
  })).min(1).max(50),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

export function parseWith<Schema extends z.ZodTypeAny>(
  schema: Schema,
  data: unknown,
): z.output<Schema> {
  const res = schema.safeParse(data);
  if (!res.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', res.error.issues
      .map(i => `${i.path.join('.')}: ${i.message}`).join('; '));
  }
  return res.data;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) { super(message); }
}
