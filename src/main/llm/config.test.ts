import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../settings/secrets', () => ({ getAnthropicKey: vi.fn() }));

import { getAnthropicKey } from '../settings/secrets';
import { anthropicApiKey } from './config';

const mockGet = vi.mocked(getAnthropicKey);

beforeEach(() => {
  mockGet.mockReset();
  delete process.env.ANTHROPIC_API_KEY;
});

describe('anthropicApiKey', () => {
  it('priorise la clé chiffrée (safeStorage) sur l\'env', () => {
    mockGet.mockReturnValue('sk-enc');
    process.env.ANTHROPIC_API_KEY = 'sk-env';
    expect(anthropicApiKey()).toBe('sk-enc');
  });

  it('retombe sur ANTHROPIC_API_KEY si pas de clé chiffrée', () => {
    mockGet.mockReturnValue(undefined);
    process.env.ANTHROPIC_API_KEY = 'sk-env';
    expect(anthropicApiKey()).toBe('sk-env');
  });

  it('renvoie undefined si ni clé chiffrée ni env', () => {
    mockGet.mockReturnValue(undefined);
    expect(anthropicApiKey()).toBeUndefined();
  });
});
