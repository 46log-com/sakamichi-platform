import type { ApiResponse } from '../../utils/auth-api.ts';

export type SaveProblem = 'failed' | 'expired';

/**
 * Why a save did not reach the server, or null when there is nothing to report.
 * A visitor who never signed in also gets 401: their selection stays in this browser only, which is not a problem.
 */
export function saveProblem(res: ApiResponse, wasSignedIn: boolean): SaveProblem | null {
  if (res.success) return null;
  if (res.httpStatus !== 401) return 'failed';
  return wasSignedIn ? 'expired' : null;
}
