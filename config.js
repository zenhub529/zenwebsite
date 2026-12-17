// FindIt Supabase configuration
// Paste your Project API URL and Publishable key below.
// Never use a secret/service_role key in a browser website.
window.FINDIT_SUPABASE_URL = "https://ndsgxcjaadnzkiobadjf.supabase.co";
window.FINDIT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_wK4cmRm0WPAms8DuxrVl7w_UtIl7tkL";

if (window.supabase &&
    window.FINDIT_SUPABASE_URL.startsWith("https://ndsgxcjaadnzkiobadjf.supabase.co") &&
    window.FINDIT_SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_wK4cmRm0WPAms8DuxrVl7w_UtIl7tkL")) {
  window.supabaseClient = window.supabase.createClient(
    window.FINDIT_SUPABASE_URL,
    window.FINDIT_SUPABASE_PUBLISHABLE_KEY
  );
} else {
  console.warn("FindIt: Add your Supabase API URL and Publishable key in config.js.");
}
