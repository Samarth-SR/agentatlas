import type { Decision, PolicyData, PolicyInput } from '@agentatlas/core/src/types';
import { evaluate } from './evaluate';
import { loadWasmAuthorizer } from './wasm';

export interface Authorizer { authorize(input: PolicyInput): Decision; engine: 'opa-wasm' | 'ts-reference' }

export async function createAuthorizer(data: PolicyData): Promise<Authorizer> {
  try {
    return { authorize: await loadWasmAuthorizer(data), engine: 'opa-wasm' };
  } catch {
    return { authorize: (input) => evaluate(input, data), engine: 'ts-reference' };
  }
}
