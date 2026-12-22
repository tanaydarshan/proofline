// Cleaned copies of five change requests on the demo site (docs/demo-seed.md), read on 22 Dec 2026.
// Only status changes, the author's account type and approval times are kept: no names, emails or account ids.
// Sample mode runs the real engine on these. It reads nothing from the viewer's site and stores nothing.

export interface SampleRequest {
  issueKey: string;
  /** One line for the sample list. */
  label: string;
  issueId: string;
  createdRaw: string;
  updatedRaw: string;
  statusId: string;
  issueTypeId: string;
  projectId: string;
  /** Status changes: [historyId, createdRaw, fromStatusId, toStatusId, authorAccountType, itemIndex]. */
  log: Array<[string, string, string, string, string, number]>;
  /** JSM approvals: [approvalId, name, decision, createdMs, completedMs]. */
  approvals: Array<[string, string, 'approved' | 'declined' | 'pending', number, number | null]>;
}

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    issueKey: 'CHG-1',
    label: 'Approved, then work started',
    issueId: '66400',
    createdRaw: '2026-12-21T16:03:28.988-0500',
    updatedRaw: '2026-12-21T16:07:46.269-0500',
    statusId: '10011',
    issueTypeId: '10009',
    projectId: '10201',
    log: [
      ['243534', '2026-12-21T16:04:55.844-0500', '10010', '10012', 'atlassian', 0],
      ['243535', '2026-12-21T16:05:05.846-0500', '10012', '10013', 'atlassian', 0],
      ['243537', '2026-12-21T16:07:29.615-0500', '10013', '10016', 'atlassian', 0],
      ['243538', '2026-12-21T16:07:46.269-0500', '10016', '10011', 'atlassian', 0]
    ],
    approvals: [
      ['3810', 'Authorize', 'approved', 1797887106308, 1797887249504]
    ]
  },
  {
    issueKey: 'CHG-2',
    label: 'Work started while the approval was pending',
    issueId: '66401',
    createdRaw: '2026-12-21T16:08:28.195-0500',
    updatedRaw: '2026-12-21T22:07:03.086-0500',
    statusId: '10011',
    issueTypeId: '10009',
    projectId: '10201',
    log: [
      ['243541', '2026-12-21T16:09:22.257-0500', '10010', '10012', 'atlassian', 0],
      ['243542', '2026-12-21T16:09:31.516-0500', '10012', '10013', 'atlassian', 0],
      ['243543', '2026-12-21T16:09:42.833-0500', '10013', '10011', 'atlassian', 0],
      ['243559', '2026-12-21T20:35:01.494-0500', '10011', '10013', 'atlassian', 0],
      ['243560', '2026-12-21T20:35:29.837-0500', '10013', '10016', 'atlassian', 0],
      ['243561', '2026-12-21T20:35:44.301-0500', '10016', '10011', 'atlassian', 0]
    ],
    approvals: [
      ['3815', 'Authorize', 'approved', 1797903302257, 1797903329716]
    ]
  },
  {
    issueKey: 'CHG-3',
    label: 'Standard change with no approval',
    issueId: '66402',
    createdRaw: '2026-12-21T16:10:47.886-0500',
    updatedRaw: '2026-12-21T16:11:17.652-0500',
    statusId: '10011',
    issueTypeId: '10009',
    projectId: '10201',
    log: [
      ['243545', '2026-12-21T16:11:07.664-0500', '10010', '10016', 'atlassian', 0],
      ['243546', '2026-12-21T16:11:17.652-0500', '10016', '10011', 'atlassian', 0]
    ],
    approvals: []
  },
  {
    issueKey: 'CHG-7',
    label: 'An automation rule started the work',
    issueId: '66406',
    createdRaw: '2026-12-21T22:02:49.293-0500',
    updatedRaw: '2026-12-21T22:05:26.974-0500',
    statusId: '10011',
    issueTypeId: '10009',
    projectId: '10201',
    log: [
      ['243564', '2026-12-21T22:03:53.253-0500', '10010', '10013', 'atlassian', 0],
      ['243566', '2026-12-21T22:04:30.788-0500', '10013', '10011', 'app', 0],
      ['243567', '2026-12-21T22:04:54.971-0500', '10011', '10013', 'atlassian', 0],
      ['243568', '2026-12-21T22:05:10.076-0500', '10013', '10016', 'atlassian', 0],
      ['243569', '2026-12-21T22:05:26.974-0500', '10016', '10011', 'atlassian', 0]
    ],
    approvals: [
      ['3817', 'Authorize', 'approved', 1797908695453, 1797908709947]
    ]
  },
  {
    issueKey: 'CHG-11',
    label: 'Emergency start, approved 22 seconds later',
    issueId: '66410',
    createdRaw: '2026-12-21T22:09:27.582-0500',
    updatedRaw: '2026-12-21T22:15:43.698-0500',
    statusId: '10011',
    issueTypeId: '10009',
    projectId: '10201',
    log: [
      ['243590', '2026-12-21T22:15:08.645-0500', '10010', '10011', 'atlassian', 0],
      ['243591', '2026-12-21T22:15:22.059-0500', '10011', '10013', 'atlassian', 0],
      ['243592', '2026-12-21T22:15:30.310-0500', '10013', '10016', 'atlassian', 0],
      ['243593', '2026-12-21T22:15:43.698-0500', '10016', '10011', 'atlassian', 0]
    ],
    approvals: [
      ['3820', 'Authorize', 'approved', 1797909322438, 1797909330199]
    ]
  }
];
