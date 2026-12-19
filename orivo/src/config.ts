// The build replaces these constants with public, browser-safe settings.
declare const ORIVO_SUPABASE_URL: string
declare const ORIVO_SUPABASE_PUBLISHABLE_KEY: string
declare const ORIVO_STORAGE_LOCATION: string

export const projectUrl = ORIVO_SUPABASE_URL
export const publicKey = ORIVO_SUPABASE_PUBLISHABLE_KEY
export const storageLocation = ORIVO_STORAGE_LOCATION
