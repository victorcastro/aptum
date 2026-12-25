import { describe, expect, it, vi } from 'vitest';

import { errorMessage } from './errors';
import { ApiError } from './fetcher';

const apiError = (status: number, detail = '') => new ApiError(status, detail, { detail });

describe('errorMessage', () => {
  it('shows the server detail for 403, 404 and 409', () => {
    const detail = 'This company is used by other experiences; only a moderator can edit it';
    expect(errorMessage(apiError(403, detail))).toBe(detail);
    expect(errorMessage(apiError(404, 'Company not found'))).toBe('Company not found');
    expect(errorMessage(apiError(409, 'Skill already exists'))).toBe('Skill already exists');
  });

  it('falls back to a message per status when there is no detail', () => {
    expect(errorMessage(apiError(401))).toBe('Your session has expired. Sign in again.');
    expect(errorMessage(apiError(403))).toBe('You do not have permission to do this.');
    expect(errorMessage(apiError(404))).toBe(
      'This item no longer exists or is not available to you.'
    );
    expect(errorMessage(apiError(409))).toBe(
      'This change conflicts with the current data. Refresh and try again.'
    );
    expect(errorMessage(apiError(422))).toBe(
      'Some values are not valid. Review them and try again.'
    );
  });

  it('hides the permission name of a missing permission', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(errorMessage(apiError(403, 'Missing permission: company:merge'))).toBe(
      'You do not have permission to do this.'
    );
    expect(log).toHaveBeenCalled();
  });

  it('keeps 5xx details out of the UI', () => {
    expect(errorMessage(new ApiError(500, '', { detail: 'Traceback' }), 'Could not save')).toBe(
      'Could not save'
    );
  });

  it('reports network failures', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe(
      'Network error. Check your connection and try again.'
    );
  });
});
