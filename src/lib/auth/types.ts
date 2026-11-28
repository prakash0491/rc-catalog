export interface AdminSession {
  id: string;
  email: string;
  name: string | null;
  sessionVersion?: number;
}
