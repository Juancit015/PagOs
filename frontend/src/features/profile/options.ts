export interface Option {
  value: string
  label: string
}

export const TIMEZONE_OPTIONS: Option[] = [
  { value: 'America/Lima', label: 'America/Lima (Perú)' },
  { value: 'America/Bogota', label: 'America/Bogota (Colombia)' },
  { value: 'America/Mexico_City', label: 'America/Mexico_City (México)' },
  { value: 'America/Guayaquil', label: 'America/Guayaquil (Ecuador)' },
  { value: 'America/La_Paz', label: 'America/La_Paz (Bolivia)' },
  { value: 'America/Santiago', label: 'America/Santiago (Chile)' },
  { value: 'America/Argentina/Buenos_Aires', label: 'America/Argentina/Buenos_Aires (Argentina)' },
  { value: 'America/Caracas', label: 'America/Caracas (Venezuela)' },
  { value: 'America/Panama', label: 'America/Panama (Panamá)' },
  { value: 'America/Santo_Domingo', label: 'America/Santo_Domingo (República Dominicana)' },
  { value: 'America/New_York', label: 'America/New_York (Estados Unidos)' },
  { value: 'Europe/Madrid', label: 'Europe/Madrid (España)' },
  { value: 'UTC', label: 'UTC' },
]

export const LOCALE_OPTIONS: Option[] = [{ value: 'es', label: 'Español' }]

export const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024
