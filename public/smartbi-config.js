/*
 * SmartBI Studio – cloud settings (optional)
 * ------------------------------------------
 * Leave both values empty to use SmartBI Studio 100% locally (no login, data stays in this browser).
 *
 * To turn on Login + Cloud dashboards + Share by link + User permissions:
 *   1. Create a free project at https://supabase.com
 *   2. Run supabase/setup.sql in Supabase → SQL Editor
 *   3. Copy the Project URL (Project Settings → Data API) and the Publishable key
 *      (Project Settings → API Keys, starts with sb_publishable_ … the legacy "anon public" key also works)
 *      NEVER paste the secret / service_role key here.
 *   4. Paste them below and save (commit) this file.
 * The publishable/anon key is designed to be public; your data is protected by the Row Level Security rules in setup.sql.
 */
window.SMARTBI_CONFIG = {
  supabaseUrl: 'https://nzhmhmiystkfwdimptar.supabase.co',
  supabaseAnonKey: 'sb_publishable_3NICzpkrqRdGJlpu-XX0JQ_tTPX1Km3',
};
