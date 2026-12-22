import { z } from 'zod';

export const IdSchema = z.string().uuid('Invalid id format, expected UUID');
export type Id = z.infer<typeof IdSchema>;