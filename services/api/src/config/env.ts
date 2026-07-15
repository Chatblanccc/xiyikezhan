import { z } from 'zod';

const booleanFromString = z.preprocess(
  (value) => value === true || value === 'true',
  z.boolean(),
);

export const wechatTemplateValueSourceSchema = z.enum([
  'orderNumber',
  'orderStatus',
  'eventTitle',
  'eventDetail',
  'expectedAt',
  'createdAt',
  'pickupCode',
  'payableYuan',
  'fulfillmentType',
  'storeName',
]);

const wechatTemplateFieldSchema = z.union([
  wechatTemplateValueSourceSchema,
  z.object({ source: wechatTemplateValueSourceSchema, fallback: z.string().max(100).optional() }).strict(),
  z.object({ literal: z.string().min(1).max(100) }).strict(),
]);

const wechatSubscriptionTemplateSchema = z.object({
  templateId: z.string().min(1).max(128),
  requestAtCheckout: z.boolean().default(false),
  page: z.string().min(1).max(1024).optional(),
  miniprogramState: z.enum(['developer', 'trial', 'formal']).default('formal'),
  language: z.enum(['zh_CN', 'en_US', 'zh_HK', 'zh_TW']).default('zh_CN'),
  fields: z.record(z.string().min(1).max(64), wechatTemplateFieldSchema)
    .refine((fields) => Object.keys(fields).length > 0, 'At least one template field is required.'),
}).strict();

export const wechatSubscriptionTemplatesSchema = z.record(
  z.string().min(1).max(64),
  wechatSubscriptionTemplateSchema,
);

export type WechatSubscriptionTemplates = z.infer<typeof wechatSubscriptionTemplatesSchema>;

export function parseWechatSubscriptionTemplates(value?: string): WechatSubscriptionTemplates {
  if (!value?.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('WECHAT_SUBSCRIPTION_TEMPLATES_JSON must be valid JSON.');
  }
  const result = wechatSubscriptionTemplatesSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Invalid WECHAT_SUBSCRIPTION_TEMPLATES_JSON: ${result.error.issues[0]?.message ?? 'invalid value'}`);
  }
  return result.data;
}

const baseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  BUSINESS_TIME_ZONE: z.string().default('Asia/Shanghai'),
  CORS_ORIGINS: z.string().default('http://localhost:5174'),
  DATABASE_URL: z.string().min(1),
  ADMIN_JWT_SECRET: z.string().min(32),
  CUSTOMER_JWT_SECRET: z.string().min(32),
  INTERNAL_JOB_TOKEN: z.string().min(32),
  ALLOW_DEV_AUTH: booleanFromString.default(false),
  SEED_ADMIN_PASSWORD: z.string().min(12).optional(),
  PAYMENT_PROVIDER: z.enum(['mock', 'wechat']).default('mock'),
  MOCK_PAYMENT_NOTIFY_TOKEN: z.string().optional(),
  WECHAT_APP_ID: z.string().optional(),
  WECHAT_APP_SECRET: z.string().optional(),
  WECHAT_MCH_ID: z.string().optional(),
  WECHAT_MCH_SERIAL_NO: z.string().optional(),
  WECHAT_MCH_PRIVATE_KEY_BASE64: z.string().optional(),
  WECHAT_API_V3_KEY: z.string().length(32).optional(),
  WECHAT_PLATFORM_CERTIFICATE_BASE64: z.string().optional(),
  WECHAT_PLATFORM_CERTIFICATE_SERIAL_NO: z.string().optional(),
  WECHAT_NOTIFY_URL: z.string().url().optional(),
  WECHAT_REFUND_NOTIFY_URL: z.string().url().optional(),
  WECHAT_OPERATIONS_PROVIDER: z.enum(['mock', 'wechat']).default('mock'),
  WECHAT_SUBSCRIPTION_ENABLED: booleanFromString.default(false),
  WECHAT_SUBSCRIPTION_TEMPLATES_JSON: z.string().optional(),
  WECHAT_SHIPPING_INFO_ENABLED: booleanFromString.default(false),
  WECHAT_OPERATION_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(6),
  WECHAT_OPERATION_BASE_DELAY_SECONDS: z.coerce.number().int().min(5).max(3600).default(30),
});

export type AppEnv = z.infer<typeof baseSchema>;

export function validateEnv(input: Record<string, unknown>): AppEnv {
  const env = baseSchema.parse(input);
  const subscriptionTemplates = parseWechatSubscriptionTemplates(env.WECHAT_SUBSCRIPTION_TEMPLATES_JSON);
  if (env.NODE_ENV === 'production' && env.PAYMENT_PROVIDER === 'mock') {
    throw new Error('PAYMENT_PROVIDER=mock is forbidden in production.');
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: env.BUSINESS_TIME_ZONE }).format(new Date());
  } catch {
    throw new Error(`Invalid BUSINESS_TIME_ZONE: ${env.BUSINESS_TIME_ZONE}`);
  }
  if (env.NODE_ENV === 'production'
    && (typeof input.CORS_ORIGINS !== 'string' || !input.CORS_ORIGINS.trim() || input.CORS_ORIGINS.includes('*'))) {
    throw new Error('CORS_ORIGINS must be explicitly set to a non-wildcard allowlist in production.');
  }
  if (env.NODE_ENV === 'production' && env.ALLOW_DEV_AUTH) {
    throw new Error('ALLOW_DEV_AUTH=true is forbidden in production.');
  }
  if (env.NODE_ENV === 'production') {
    const invalidOrigins = env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
      .filter((origin) => !origin.startsWith('https://') || /localhost|127\.0\.0\.1/i.test(origin));
    if (invalidOrigins.length > 0) {
      throw new Error('Production CORS_ORIGINS must contain only non-local HTTPS origins.');
    }
  }
  if (env.NODE_ENV === 'production' && (!env.WECHAT_APP_ID || !env.WECHAT_APP_SECRET)) {
    throw new Error('WECHAT_APP_ID and WECHAT_APP_SECRET are required in production.');
  }
  const wechatOperationsEnabled = env.WECHAT_SUBSCRIPTION_ENABLED || env.WECHAT_SHIPPING_INFO_ENABLED;
  if (env.NODE_ENV === 'production' && wechatOperationsEnabled && env.WECHAT_OPERATIONS_PROVIDER !== 'wechat') {
    throw new Error('WECHAT_OPERATIONS_PROVIDER=wechat is required when WeChat operations are enabled in production.');
  }
  if (env.WECHAT_SUBSCRIPTION_ENABLED && Object.keys(subscriptionTemplates).length === 0) {
    throw new Error('WECHAT_SUBSCRIPTION_TEMPLATES_JSON is required when subscription messages are enabled.');
  }
  if (env.WECHAT_SUBSCRIPTION_ENABLED) {
    const checkoutTemplateIds = new Set(Object.values(subscriptionTemplates)
      .filter((template) => template.requestAtCheckout)
      .map((template) => template.templateId));
    if (checkoutTemplateIds.size === 0 || checkoutTemplateIds.size > 3) {
      throw new Error('Enabled subscription messages require 1 to 3 unique requestAtCheckout template IDs.');
    }
  }
  if (env.WECHAT_OPERATIONS_PROVIDER === 'wechat' && wechatOperationsEnabled
    && (!env.WECHAT_APP_ID || !env.WECHAT_APP_SECRET)) {
    throw new Error('WECHAT_APP_ID and WECHAT_APP_SECRET are required for WeChat operations.');
  }
  if (env.WECHAT_SHIPPING_INFO_ENABLED && env.WECHAT_OPERATIONS_PROVIDER === 'wechat'
    && (env.PAYMENT_PROVIDER !== 'wechat' || !env.WECHAT_MCH_ID)) {
    throw new Error('WeChat shipping info requires PAYMENT_PROVIDER=wechat and WECHAT_MCH_ID.');
  }
  if (env.PAYMENT_PROVIDER === 'wechat') {
    const required = [
      'WECHAT_APP_ID',
      'WECHAT_MCH_ID',
      'WECHAT_MCH_SERIAL_NO',
      'WECHAT_MCH_PRIVATE_KEY_BASE64',
      'WECHAT_API_V3_KEY',
      'WECHAT_PLATFORM_CERTIFICATE_BASE64',
      'WECHAT_PLATFORM_CERTIFICATE_SERIAL_NO',
      'WECHAT_NOTIFY_URL',
      'WECHAT_REFUND_NOTIFY_URL',
    ] as const;
    const missing = required.filter((key) => !env[key]);
    if (missing.length > 0) {
      throw new Error(`Missing WeChat Pay configuration: ${missing.join(', ')}`);
    }
  }
  if (env.NODE_ENV === 'production') {
    const callbackUrls = [env.WECHAT_NOTIFY_URL, env.WECHAT_REFUND_NOTIFY_URL].filter(Boolean) as string[];
    if (callbackUrls.some((value) => !value.startsWith('https://') || /localhost|127\.0\.0\.1/i.test(value))) {
      throw new Error('Production WeChat callback URLs must be non-local HTTPS URLs.');
    }
  }
  return env;
}
