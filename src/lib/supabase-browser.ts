import { createClient } from '@supabase/supabase-js'

// Cliente singleton para uso en componentes del navegador (client components)
export const supabaseBrowser = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
)
