
import { createClient } from
'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const SUPABASE_URL =
'https://zntocrlixbknvalvrsly.supabase.co';

const SUPABASE_KEY =
'sb_publishable_4a-4DChsqqxX5T4-L-Ex8w_kAjiZM5l';

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);
