import { z } from 'zod';
import {
  DEFAULT_DAY,
  DEFAULT_NEEDS,
  DEFAULT_TIME_MINUTES,
  NEED_MAX,
  NEED_MIN,
} from '../../shared/constants.ts';

const clampedNeed = (fallback: number) =>
  z
    .number()
    .finite()
    .transform((v) => Math.min(NEED_MAX, Math.max(NEED_MIN, v)))
    .optional()
    .default(fallback);

export const needsSchema = z
  .object({
    energy: clampedNeed(DEFAULT_NEEDS.energy),
    hunger: clampedNeed(DEFAULT_NEEDS.hunger),
    fun: clampedNeed(DEFAULT_NEEDS.fun),
    hygiene: clampedNeed(DEFAULT_NEEDS.hygiene),
  })
  .default({ ...DEFAULT_NEEDS });

export const decideBodySchema = z.object({
  characterId: z.string().trim().min(1).optional().default('alex'),
  day: z.coerce.number().finite().optional().default(DEFAULT_DAY),
  timeMinutes: z.coerce.number().finite().optional().default(DEFAULT_TIME_MINUTES),
  needs: needsSchema,
});

export const chatBodySchema = decideBodySchema.extend({
  message: z.string().trim().min(1, 'message is required'),
});

export const eventBodySchema = z.object({
  characterId: z.string().trim().min(1).optional().default('alex'),
  content: z.string().trim().min(1, 'content is required'),
});

export const converseBodySchema = z.object({
  speakerId: z.enum(['alex', 'maya']).optional().default('alex'),
  listenerId: z.enum(['alex', 'maya']).optional().default('maya'),
  day: z.coerce.number().finite().optional().default(DEFAULT_DAY),
  timeMinutes: z.coerce.number().finite().optional().default(DEFAULT_TIME_MINUTES),
  speakerNeeds: needsSchema,
  listenerNeeds: needsSchema,
});
