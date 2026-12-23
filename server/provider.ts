import { google } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';

export type SupportedProvider = 'google';

export interface ActiveModel {
  model: LanguageModel;
  provider: SupportedProvider;
  modelName: string;
}

const DEFAULT_MODELS: Record<SupportedProvider, string> = {
  google: 'gemini-2.5-flash',
};

/**
 * Modular AI SDK provider factory.
 * To add another provider later (e.g. openai, anthropic, ollama):
 * 1. Install its `@ai-sdk/<provider>` package
 * 2. Add it to `SupportedProvider` and `DEFAULT_MODELS`
 * 3. Add a `case` branch in `resolveProviderModel()`
 */
export function resolveProviderModel(): ActiveModel | null {
  const providerRaw = (process.env.AI_PROVIDER || 'google').toLowerCase().trim();
  const modelName = process.env.AI_MODEL?.trim() || DEFAULT_MODELS.google;

  switch (providerRaw) {
    case 'google': {
      const apiKey =
        process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) return null;
      return {
        model: google(modelName),
        provider: 'google',
        modelName,
      };
    }
    default: {
      console.warn(`[ai-provider] Unsupported AI_PROVIDER "${providerRaw}", falling back to local utility AI.`);
      return null;
    }
  }
}

export function getProviderStatus() {
  const active = resolveProviderModel();
  return {
    aiEnabled: active !== null,
    provider: active?.provider ?? (process.env.AI_PROVIDER || 'google'),
    model: active?.modelName ?? (process.env.AI_MODEL || DEFAULT_MODELS.google),
  };
}
