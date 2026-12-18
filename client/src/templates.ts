export interface DocumentTemplate {
  id: string;
  label: string;
  subtitle: string;
  title: string;
  contentHtml: string;
  accent: 'blue' | 'emerald' | 'violet';
}

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'blank',
    label: 'Blank Document',
    subtitle: 'Start from a clean page',
    title: 'Untitled Document',
    contentHtml: '<p></p>',
    accent: 'blue',
  },
  {
    id: 'meeting',
    label: 'Meeting Notes',
    subtitle: 'Agenda, decisions & action items',
    title: 'Team Sync — Meeting Notes',
    accent: 'emerald',
    contentHtml: [
      '<h1>Team Sync — Meeting Notes</h1>',
      '<p><strong>Date:</strong> Today &nbsp;|&nbsp; <strong>Facilitator:</strong> Team</p>',
      '<h2>Agenda</h2>',
      '<ul><li><p>Progress updates &amp; blockers</p></li><li><p>Key product decisions</p></li></ul>',
      '<h2>Action Items</h2>',
      '<ol><li><p>Assign owner and due date for top priority</p></li><li><p>Share summary with stakeholders</p></li></ol>',
    ].join(''),
  },
  {
    id: 'spec',
    label: 'Project Spec',
    subtitle: 'Problem, scope & architecture',
    title: 'Feature Proposal & Spec',
    accent: 'violet',
    contentHtml: [
      '<h1>Feature Proposal &amp; Spec</h1>',
      '<h2>1. Problem Statement</h2>',
      '<p>Summarize the user pain point and measurable success criteria.</p>',
      '<h2>2. Proposed Solution</h2>',
      '<ul><li><p><strong>In scope:</strong> Core workflow and persistence</p></li><li><p><strong>Out of scope:</strong> Future enhancements</p></li></ul>',
      '<blockquote><p>Keep scope focused on high-impact user outcomes.</p></blockquote>',
    ].join(''),
  },
];
