// The two probes as Jira calls, made as the signed-in user (blueprint 9.1). Only status codes leave this file.

import api, { route } from '@forge/api';
import type { ProbeCalls } from './authorize';

export const userProbeCalls: ProbeCalls = {
  async issueStatus(issueKey) {
    const response = await api
      .asUser()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary`, { headers: { Accept: 'application/json' } });
    return response.status;
  },
  async approvalsStatus(issueKey) {
    const response = await api
      .asUser()
      .requestJira(route`/rest/servicedeskapi/request/${issueKey}/approval?limit=1`, { headers: { Accept: 'application/json' } });
    return response.status;
  }
};
