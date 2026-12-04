import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Thiếu biến môi trường VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY. ' +
      'Với môi trường dev local, hãy chạy `npm run db:setup` (hoặc tạo `.env.development.local` theo `.env.example`).',
  )
}

export const supabase = createClient(supabaseUrl, supabasePublishableKey)
