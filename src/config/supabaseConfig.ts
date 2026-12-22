/**
 * Public Supabase client configuration matching SupabaseConfig.kt.
 * Only the public Project URL and Publishable Key are used here.
 * NEVER embed a Secret or service_role key in the web client.
 */
export const SupabaseConfig = {
  PROJECT_URL: 'https://cjohlsaropzqsattnfwh.supabase.co',
  PUBLISHABLE_KEY: 'sb_publishable_rAX_RFnQH_wT_Q6k_J7oVA_xy9f8m_T',
  APP_VERSION: '2.0.0',
  SCHEMA_VERSION: 'am_jam_v1',

  get REALTIME_WSS_URL(): string {
    return (
      SupabaseConfig.PROJECT_URL.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://') +
      `/realtime/v1/websocket?apikey=${encodeURIComponent(SupabaseConfig.PUBLISHABLE_KEY)}&vsn=1.0.0`
    );
  },
};
