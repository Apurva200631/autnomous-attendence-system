export type UserRole = 'student' | 'teacher' | 'admin';
export type School = 'computing' | 'business' | 'pharmacy' | 'design';

export interface UserProfile {
  uid: string;
  rollNo: string;
  email: string;
  parentEmail?: string;
  role: UserRole;
  school: School;
  batch?: string;
  fullName: string;
  isPasswordChanged: boolean;
  bannedUntil?: string; // ISO string
  faceDescriptor?: number[];
}

export interface AttendanceRecord {
  id?: string;
  studentId: string;
  rollNo: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO string
  checkOutTime?: string; // ISO string
  status: 'present' | 'late' | 'proxy_attempt' | 'early_leave';
  school: School;
  batch?: string;
}

export interface TimetableSlot {
  id?: string;
  batch: string;
  subject: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  lateLimit: number; // minutes
  dayOfWeek: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
}

export interface AppNotification {
  id?: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'success';
  timestamp: string;
  read: boolean;
}
