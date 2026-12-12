import { z } from 'zod'

const envSchema = z.object({
  VITE_API_BASE_URL: z.string().url().default('http://localhost:8000/api/v1'),
  VITE_APP_NAME: z.string().min(1).default('VaidyaX'),
  VITE_OSM_TILE_URL: z
    .string()
    .min(1)
    .default('https://tile.openstreetmap.org/{z}/{x}/{y}.png'),
  VITE_OSRM_BASE_URL: z.string().url().default('https://router.project-osrm.org'),
})

const parsed = envSchema.safeParse({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME,
  VITE_OSM_TILE_URL: import.meta.env.VITE_OSM_TILE_URL,
  VITE_OSRM_BASE_URL: import.meta.env.VITE_OSRM_BASE_URL,
})

if (!parsed.success) {
  console.error('Invalid frontend environment configuration:', parsed.error.flatten().fieldErrors)
}

export const env = parsed.success
  ? parsed.data
  : {
      VITE_API_BASE_URL: 'http://localhost:8000/api/v1',
      VITE_APP_NAME: 'VaidyaX',
      VITE_OSM_TILE_URL: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      VITE_OSRM_BASE_URL: 'https://router.project-osrm.org',
    }
