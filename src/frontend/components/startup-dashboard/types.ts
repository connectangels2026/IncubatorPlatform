export type DashboardTab = 'overview' | 'pitch' | 'tech' | 'activity' | 'surveys' | 'policies' | 'mous' | 'competitive' | 'investors';

export interface CompetitorEntry {
  name: string;
  website?: string;
  type: 'Direct' | 'Indirect' | 'Emerging' | string;
  hq_or_region: string;
  founded_or_stage: string;
  target_segment: string;
  core_offering: string;
  pricing_or_model: string;
  estimated_scale_or_funding: string;
  strengths: string[];
  weaknesses: string[];
  our_advantage: string;
}

export interface FeatureComparisonRow {
  dimension: string;
  startup_status: 'Yes' | 'Partial' | 'Planned' | 'No' | string;
  startup_note: string;
  competitor_assessments: Array<{
    competitor_name: string;
    status: 'Yes' | 'Partial' | 'No' | 'Unknown' | string;
    note?: string;
  }>;
}

export interface CompetitiveAnalysisSource {
  title: string;
  url: string;
  published_at?: string;
}

export interface CompetitiveAnalysisReport {
  startup_id: string;
  startup_name: string;
  analyzed_at: string;
  analysis_date_label: string;
  market_year: number;
  executive_summary: string;
  market_landscape: {
    sector: string;
    market_size_or_growth: string;
    key_trends: string[];
    white_space_opportunity: string;
  };
  competitive_moat_score: number;
  competitors: CompetitorEntry[];
  feature_matrix: FeatureComparisonRow[];
  strategic_recommendations: string[];
  market_risks: string[];
  sources: CompetitiveAnalysisSource[];
  model_used?: string;
  search_powered?: boolean;
}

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
