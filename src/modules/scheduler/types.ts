export type ScheduleId = string;

export interface Schedule {
  id: ScheduleId;
  postId: string;
  runAt: Date;
  timezone: string;
  enabled: boolean;
}
