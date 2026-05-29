interface EnvConfig {
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  ENCRYPTION_SECRET: string;
  REDIS_HOST: string;
  REDIS_PORT: number;
  ALLOW_MOCK_BANK_HEADERS: boolean;
  MAX_RETRIES: number;
  RETRY_BASE_DELAY_MS: number;
  RETRY_MAX_DELAY_MS: number;
}

const getEnv = <T extends keyof EnvConfig>(key: T): EnvConfig[T] => {
  const value = process.env[key];

  const numericKeys: (keyof EnvConfig)[] = [
    'PORT',
    'REDIS_PORT',
    'MAX_RETRIES',
    'RETRY_BASE_DELAY_MS',
    'RETRY_MAX_DELAY_MS',
  ];

  if (numericKeys.includes(key)) {
    return parseInt(value as string, 10) as EnvConfig[T];
  }

  if (key === 'ALLOW_MOCK_BANK_HEADERS') {
    return (value !== 'false') as EnvConfig[T];
  }

  return value as EnvConfig[T];
};

export const ENV = new Proxy<EnvConfig>({} as EnvConfig, {
  get: (_, key: keyof EnvConfig) => getEnv(key),
});
