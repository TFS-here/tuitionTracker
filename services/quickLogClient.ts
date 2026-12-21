import { User } from 'firebase/auth';
import { Student, StudentGroup } from '../types';
import {
  buildQuickLogContext,
  MAX_QUICK_LOG_INPUT_LENGTH,
  ValidatedQuickLogResult,
  validateQuickLogResponse,
} from '../utils/quickLog';

const REQUEST_TIMEOUT_MS = 15_000;

export type QuickLogErrorCode =
  | 'unconfigured'
  | 'auth_required'
  | 'rate_limited'
  | 'network'
  | 'server';

export class QuickLogError extends Error {
  code: QuickLogErrorCode;

  constructor(code: QuickLogErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'QuickLogError';
  }
}

export function getQuickLogEndpoint(): string | null {
  const baseUrl = process.env.EXPO_PUBLIC_QUICK_LOG_API_URL?.trim();
  if (!baseUrl) return null;
  return `${baseUrl.replace(/\/+$/, '')}/parse`;
}

export async function parseQuickLogEntry(params: {
  text: string;
  user: User | null;
  students: readonly Student[];
  groups: readonly StudentGroup[];
  today: string;
}): Promise<ValidatedQuickLogResult> {
  const endpoint = getQuickLogEndpoint();
  if (!endpoint) {
    throw new QuickLogError(
      'unconfigured',
      'Quick Log proxy is not configured yet. Deploy workers/quick-log and set EXPO_PUBLIC_QUICK_LOG_API_URL in .env.'
    );
  }

  const { text, user, students, groups, today } = params;
  if (!user) {
    throw new QuickLogError(
      'auth_required',
      'Sign in to use Quick Log. Manual attendance and payment logging still work offline.'
    );
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return { actions: [], warnings: ['Write a short note first.'], rejectedCount: 0 };
  }
  if (trimmed.length > MAX_QUICK_LOG_INPUT_LENGTH) {
    throw new QuickLogError(
      'server',
      `Please keep your note under ${MAX_QUICK_LOG_INPUT_LENGTH} characters.`
    );
  }

  const idToken = await user.getIdToken();
  const context = buildQuickLogContext(students, groups, today);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        text: trimmed,
        today: context.today,
        roster: context.roster,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new QuickLogError('network', 'Request timed out. Check your connection and try again.');
    }
    throw new QuickLogError('network', 'Could not reach Quick Log service while offline.');
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 429) {
    throw new QuickLogError('rate_limited', 'Too many requests — please wait a minute and try again.');
  }
  if (response.status === 401 || response.status === 403) {
    throw new QuickLogError('auth_required', 'Session expired. Please sign in again.');
  }
  if (!response.ok) {
    throw new QuickLogError('server', 'Quick Log service could not parse that note right now.');
  }

  const json = await response.json();
  return validateQuickLogResponse(json, students, groups);
}
