export type DashboardTab = 'overview' | 'pitch' | 'tech' | 'activity' | 'surveys' | 'policies';

export interface StartupProfile {
  id: string;
  name: string;
  batch: string;
  tagline: string;
  stage: string;
  stageProgress?: number | null;
  track?: 'hardware' | 'software' | 'both' | null;
  incubatorName: string;
  logo_url?: string | null;
  logo_color?: string | null;
  initials?: string | null;
}

export interface MilestoneItem {
  id: string;
  title: string;
  category: string;
  dueDate: string;
  completed: boolean;
  assignedMentor?: {
    name: string;
    avatar?: string;
  };
}

export interface ScheduleEventItem {
  id: string;
  title: string;
  type: string;
  speaker: string;
  timing: string;
  starts_at?: string;
  link?: string;
  source?: string;
  status?: string;
  scheduled_date?: string;
  start_time?: string;
  end_time?: string;
  mentor_id?: string;
  mentor_feedback?: string | null;
  mentor_feedback_scores?: Record<string, number> | null;
  startup_rating?: number | null;
  startup_feedback?: string | null;
  action_points?: any[];
}

export interface DeckRevision {
  version: string;
  date: string;
  author: string;
  keyChanges: string;
  status: 'Approved' | 'Archived';
}

export interface ActivityLogItem {
  id: string;
  title: string;
  tag: 'Pitch Approval' | 'Mentor Feedback' | 'Lab Reservation' | 'Milestone';
  author: string;
  timestamp: string;
  quote?: string;
  scores?: {
    team: number;
    traction: number;
    market: number;
    tech: number;
  };
  reply?: {
    author: string;
    role: string;
    timestamp: string;
    message: string;
  };
}


export interface ApplicationSummary {
  id: string;
  incubator_name_text?: string;
  organization?: { id: string; name: string };
  form_data?: any;
  status: string;
  super_admin_status?: string;
  incubator_response_status?: string;
  reviewer_comments?: string;
  created_at?: string;
}
