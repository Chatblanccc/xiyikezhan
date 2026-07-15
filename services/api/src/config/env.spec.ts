import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const base = {
  NODE_ENV: 'development',
  DATABASE_URL: 'mysql://user:pass@localhost:3306/xiyi',
  ADMIN_JWT_SECRET: 'a'.repeat(32),
  CUSTOMER_JWT_SECRET: 'b'.repeat(32),
  INTERNAL_JOB_TOKEN: 'c'.repeat(32),
  CORS_ORIGINS: 'https://admin.xiyi.example',
};

describe('validateEnv', () => {
  it('accepts mock payment in an isolated development environment', () => {
    expect(validateEnv({ ...base, PAYMENT_PROVIDER: 'mock' }).PAYMENT_PROVIDER).toBe('mock');
  });

  it('refuses to boot production with mock payments', () => {
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      WECHAT_APP_ID: 'wx-app',
      WECHAT_APP_SECRET: 'server-secret',
      PAYMENT_PROVIDER: 'mock',
    })).toThrow(/forbidden/i);
  });

  it('requires every WeChat Pay credential when the production adapter is selected', () => {
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'wechat' })).toThrow(/Missing WeChat Pay configuration/);
  });

  it('requires an explicit non-wildcard CORS allowlist in production', () => {
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      PAYMENT_PROVIDER: 'wechat',
      CORS_ORIGINS: '*',
    })).toThrow(/CORS_ORIGINS/);
  });

  it('forbids development auth and local HTTP origins in production', () => {
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      PAYMENT_PROVIDER: 'wechat',
      ALLOW_DEV_AUTH: 'true',
    })).toThrow(/ALLOW_DEV_AUTH/);
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      PAYMENT_PROVIDER: 'wechat',
      CORS_ORIGINS: 'http://localhost:5173',
    })).toThrow(/HTTPS origins/);
  });

  it('requires valid real template configuration when subscription messages are enabled', () => {
    expect(() => validateEnv({
      ...base,
      WECHAT_SUBSCRIPTION_ENABLED: 'true',
    })).toThrow(/WECHAT_SUBSCRIPTION_TEMPLATES_JSON/);
    expect(() => validateEnv({
      ...base,
      WECHAT_SUBSCRIPTION_ENABLED: 'true',
      WECHAT_SUBSCRIPTION_TEMPLATES_JSON: '{not-json}',
    })).toThrow(/valid JSON/);
    expect(validateEnv({
      ...base,
      WECHAT_SUBSCRIPTION_ENABLED: 'true',
      WECHAT_SUBSCRIPTION_TEMPLATES_JSON: JSON.stringify({
        PAYMENT_SUCCEEDED: {
          templateId: 'configured-in-wechat-console',
          requestAtCheckout: true,
          fields: { phrase1: 'eventTitle' },
        },
      }),
    }).WECHAT_SUBSCRIPTION_ENABLED).toBe(true);
  });

  it('hard-gates enabled production operations behind the real WeChat adapter', () => {
    const productionWechat = {
      ...base,
      NODE_ENV: 'production',
      PAYMENT_PROVIDER: 'wechat',
      WECHAT_APP_ID: 'wx-app',
      WECHAT_APP_SECRET: 'server-secret',
      WECHAT_MCH_ID: 'merchant-id',
      WECHAT_MCH_SERIAL_NO: 'serial',
      WECHAT_MCH_PRIVATE_KEY_BASE64: 'private-key',
      WECHAT_API_V3_KEY: 'k'.repeat(32),
      WECHAT_PLATFORM_CERTIFICATE_BASE64: 'platform-certificate',
      WECHAT_PLATFORM_CERTIFICATE_SERIAL_NO: 'platform-serial',
      WECHAT_NOTIFY_URL: 'https://api.xiyi.example/v1/wechat-pay/notify',
      WECHAT_REFUND_NOTIFY_URL: 'https://api.xiyi.example/v1/wechat-pay/refund-notify',
      WECHAT_SHIPPING_INFO_ENABLED: 'true',
    };
    expect(() => validateEnv({
      ...productionWechat,
      WECHAT_OPERATIONS_PROVIDER: 'mock',
    })).toThrow(/WECHAT_OPERATIONS_PROVIDER=wechat/);
    expect(validateEnv({
      ...productionWechat,
      WECHAT_OPERATIONS_PROVIDER: 'wechat',
    })).toMatchObject({
      WECHAT_OPERATIONS_PROVIDER: 'wechat',
      WECHAT_SHIPPING_INFO_ENABLED: true,
    });
  });
});
