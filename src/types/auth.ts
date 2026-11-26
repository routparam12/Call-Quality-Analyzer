export type WorkflowStage =
  | 'Uploaded'
  | 'Transcribing'
  | 'Analyzed'
  | 'Auto-cleared'
  | 'Needs review'
  | 'In review'
  | 'Done';

export interface ProjectMembershipView {
  project_id: string;
  project_name: string;
  project_slug: string;
  role_id: string;
  role_name: string;
  permissions: string[];
}

export interface AuthUserProfile {
  user_id: string;
  org_id: string;
  org_name: string;
  email: string;
  full_name: string;
  is_org_admin: boolean;
  mfa_enabled: boolean;
  org_permissions: string[];
  projects: ProjectMembershipView[];
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  idle_timeout_minutes: number;
  user: AuthUserProfile;
}

export interface AuthProviderInfo {
  provider: string;
  supports_password_login: boolean;
  sso_configured: boolean;
  sso_label: string;
}

export interface RoleSummary {
  id: string;
  name: string;
  description: string;
  is_system: boolean;
  permissions: string[];
}

export interface ProjectSummary {
  id: string;
  org_id: string;
  name: string;
  slug: string;
  description: string;
  retention_days: number;
  created_at: string;
}

export interface UserProjectMembership {
  project_id: string;
  project_name: string;
  role_id: string;
  role_name: string;
}

export interface UserSummary {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_org_admin: boolean;
  mfa_enabled: boolean;
  auth_provider: string;
  last_login_at: string | null;
  created_at: string;
  memberships: UserProjectMembership[];
}

export interface InviteRecord {
  id: string;
  email: string;
  full_name: string;
  project_id: string | null;
  project_name: string | null;
  role_id: string;
  role_name: string;
  is_org_admin: boolean;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  org_id: string;
  project_id: string | null;
  actor_user_id: string | null;
  actor_email: string;
  action: string;
  resource_type: string;
  resource_id: string;
  status: string;
  ip_address: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ProjectCallRecord {
  id: string;
  project_id: string;
  batch_id: string;
  review_batch_id: string | null;
  file_name: string;
  analyzed_at: string;
  duration_sec: number;
  channel: string;
  csa_name: string;
  csa_id: string;
  customer_name: string;
  customer_tier: string;
  workflow_stage: WorkflowStage;
  priority: 'critical' | 'high' | 'medium' | 'normal';
  flag_status: 'open' | 'reviewing' | 'resolved';
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string;
  customer_start_score: number;
  customer_end_score: number;
  abuse_flag: boolean;
  abuse_score: number;
  csa_score: number;
  satisfaction_index: number;
  verdict: string;
  override_reason: string | null;
  overridden_by: string | null;
  overridden_at: string | null;
  pii_redacted: boolean;
  payload: {
    audioSummary?: string;
    transcript?: Array<{
      timestamp: string;
      speaker: string;
      text: string;
      emotion?: string;
    }>;
    waveform?: number[];
    subagents?: Record<string, unknown>;
  };
  created_at: string;
}

export interface ReviewBatchRecord {
  id: string;
  project_id: string;
  name: string;
  start_date: string;
  end_date: string;
  reviewer_ids: string[];
  status: string;
  call_count: number;
  created_at: string;
}

export interface SpecRecord {
  id: string;
  project_id: string;
  name: string;
  version: string;
  description: string;
  criteria: Array<{ id: string; title: string; weight: number }>;
  golden_call_ids: string[];
  updated_by: string | null;
  updated_at: string;
}

export interface ConnectorRecord {
  id: string;
  project_id: string;
  name: string;
  provider_type: string;
  config: Record<string, unknown>;
  status: string;
  last_sync_at: string | null;
  created_at: string;
}
