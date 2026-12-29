export type Role = "applicant" | "recruiter" | "admin";
export interface User { id: string; name: string; email: string; role: Role }
export interface Session { user: User; accessToken: string; tokenType: string; expiresIn: string }
export interface Job {
  id: string;
  company_id: string;
  company_name: string;
  title: string;
  description: string;
  location: string;
  status: "draft" | "open" | "closed";
  created_at: string;
  updated_at: string;
}
export type ApplicationStatus = "submitted" | "reviewing" | "rejected" | "accepted";
export interface Application {
  id: string;
  job_id: string;
  job_title?: string;
  job_status?: "draft" | "open" | "closed";
  company_name?: string;
  applicant_name?: string;
  applicant_email?: string;
  resume_filename: string | null;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
}
export interface JobInput { title: string; description: string; location: string; status: "draft" | "open" | "closed" }
