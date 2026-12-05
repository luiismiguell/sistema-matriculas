const SUPABASE_URL = "https://qasgzavnykkssjasbcgh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_XlsraJuSabfxuCgcFNEB9A_NnsjT36l";

let supabaseClient = null;

function getSupabaseClient() {
  if (!supabaseClient) {
    if (!window.supabase) {
      throw new Error("Biblioteca do Supabase não encontrada. Verifique o script CDN.");
    }
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    window.supabaseClient = supabaseClient;
  }
  return supabaseClient;
}

getSupabaseClient();