import { invoke } from '@forge/bridge';

type Body = Record<string, unknown> | void;

/**
 * Calls a resolver defined in src/resolvers and returns its result.
 * Use this instead of invoke() directly: it unwraps the response shape that carries metadata.
 */
export async function callBackend<T extends Body>(name: string, payload?: Record<string, unknown>): Promise<T> {
  const response = await invoke<T>(name, payload);
  if (response && typeof response === 'object' && 'body' in response && 'metadata' in response) {
    return response.body as T;
  }
  return response as T;
}
