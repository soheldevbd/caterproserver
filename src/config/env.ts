import 'dotenv/config';
import { z } from 'zod';
const schema=z.object({NODE_ENV:z.enum(['development','production','test']).default('development'),PORT:z.coerce.number().default(5000),SERVER_URL:z.string().url(),CLIENT_URL:z.string().url(),MONGODB_URI:z.string().min(1),BETTER_AUTH_SECRET:z.string().min(32),BETTER_AUTH_URL:z.string().url(),AUTH_JWKS_URL:z.string().url(),GOOGLE_CLIENT_ID:z.string().optional(),GOOGLE_CLIENT_SECRET:z.string().optional(),SSLCommerz_store_id:z.string().default(''),SSLCommerz_store_passwd:z.string().default(''),SSLCommerz_is_live:z.string().default('false'),GEMINI_API_KEY:z.string().optional(),GEMINI_MODEL:z.string().default('gemini-2.0-flash')});
export const env=schema.parse(process.env);
