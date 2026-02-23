// src/lib/supabaseClient.ts
import { createClient } from '@supabase/supabase-js';

// Variáveis de ambiente definidas no contexto do projeto
const SUPABASE_URL = 'https://bzahswhrtfpwcrijamrg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ6YWhzd2hydGZwd2NyaWphbXJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE0NTI5MTcsImV4cCI6MjA4NzAyODkxN30.QQotZ6Hr6AX6XdXphYmIdi3QlS24icsOO0xXtj4XT8Q';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);