export const courseIds = {
  survey: 'survey-course',
  moving: 'rotating-deck',
  sealed: 'sealed-chamber',
} as const;

export type CourseId = (typeof courseIds)[keyof typeof courseIds];
