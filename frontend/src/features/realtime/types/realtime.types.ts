import { z } from 'zod'

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected'

export const inventoryBedPayloadSchema = z.object({
  bed_id: z.number().int().positive(),
  category: z.string().min(1),
  total_beds: z.number().int().nonnegative(),
  occupied_beds: z.number().int().nonnegative(),
  available_beds: z.number().int().nonnegative(),
  availability_status: z.string().min(1),
  last_updated: z.string().min(1),
})

export const inventoryUpdatedEventSchema = z.object({
  type: z.literal('inventory.updated'),
  event_id: z.string().min(1),
  timestamp: z.string().min(1),
  hospital_id: z.number().int().positive(),
  bed_inventory: inventoryBedPayloadSchema,
  data_source: z.literal('synthetic_demo'),
})

export type InventoryUpdatedEvent = z.infer<typeof inventoryUpdatedEventSchema>
