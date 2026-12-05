import { z } from 'zod';

// Conservative normalization: ASCII letters and digits, spaces/hyphens only.
// Local plate formats must be validated before the database uniqueness constraint is deployed.
export const vehicleInput = z.object({
  registrationCountry: z.string().trim().regex(/^[A-Za-z]{2}$/).transform(value => value.toUpperCase()),
  registration: z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9]+(?:[ -]+[A-Za-z0-9]+)*$/),
  category: z.enum(['truck', 'van', 'trailer', 'other']),
  make: z.string().trim().min(1).max(80).optional(),
  model: z.string().trim().min(1).max(80).optional(),
  payloadKg: z.number().int().positive().max(2147483647).optional(),
  status: z.enum(['available', 'maintenance', 'inactive']).default('available'),
}).strict().transform(value => ({
  ...value,
  normalizedRegistration: value.registration.toUpperCase().replace(/[ -]/g, ''),
}));
