import { google } from '@ai-sdk/google';
import { gateway, type LanguageModel } from 'ai';
import { getCharacterConfig } from './characters.config.ts';
import type { SupportedProvider } from './types.ts';

export type { SupportedProvider };

export interface ActiveModel {
  model: LanguageModel;
  provider: SupportedProvider;
  modelName: string;
}

const DEFAULT_MODELS: Record<SupportedProvider, string> = {
  google: 'gemini-2.5-flash',
  gateway: 'deepseek/deepseek-v4.1-flash-fast',
};

function hasApiKey(provider: SupportedProvider): boolean {
  if (provider === 'google') {
    return Boolean(
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim(),
    );
  }
  return Boolean(process.env.AI_GATEWAY_API_KEY?.trim() || process.env.VERCEL_OIDC_TOKEN?.trim());
}

function createModel(provider: SupportedProvider, modelName: string): LanguageModel {
  return provider === 'google' ? google(modelName) : gateway(modelName);
}

function resolveDesired(characterId?: string): { provider: string; modelName: string } {
  const cfg = characterId ? getCharacterConfig(characterId) : undefined;
  const provider = (cfg?.provider || 'google').toLowerCase().trim();
  const defaultModel =
    provider in DEFAULT_MODELS
      ? DEFAULT_MODELS[provider as SupportedProvider]
      : DEFAULT_MODELS.google;
  return {
    provider,
    modelName: cfg?.model?.trim() || defaultModel,
  };
}

/**
 * Resolves the active AI SDK model using per-character overrides from
 * `server/characters.config.ts`. Returns `null` when the provider is
 * unsupported or missing an API key so the caller can fall back to utility AI.
 */
export function resolveProviderModel(characterId?: string): ActiveModel | null {
  const { provider, modelName } = resolveDesired(characterId);

  if (provider !== 'google' && provider !== 'gateway') {
    console.warn(
      `[ai-provider] Unsupported provider "${provider}"${characterId ? ` for ${characterId}` : ''}, falling back to local utility AI.`,
    );
    return null;
  }

  if (!hasApiKey(provider)) return null;

  return {
    model: createModel(provider, modelName),
    provider,
    modelName,
  };
}

export function getProviderStatus(characterId?: string) {
  const active = resolveProviderModel(characterId);
  const desired = resolveDesired(characterId);
  return {
    aiEnabled: active !== null,
    provider: active?.provider ?? desired.provider,
    model: active?.modelName ?? desired.modelName,
  };
}
