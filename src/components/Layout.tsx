import { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { auth } from '../firebase';
import { LogOut, User, Camera, Shield, GraduationCap, ClipboardList } from 'lucide-react';
import { UserProfile } from '../types';

import Logo from './Logo';
import NotificationCenter from './NotificationCenter';
import ThemeToggle from './ThemeToggle';

interface LayoutProps {
  children: ReactNode;
  userProfile: UserProfile | null;
}

export default function Layout({ children, userProfile }: LayoutProps) {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await auth.signOut();
    navigate('/login');
  };

  const needsEnrollment = userProfile?.role === 'student' && !userProfile.faceDescriptor;

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex flex-col transition-colors duration-300">
      {needsEnrollment && (
        <div className="bg-blue-600 dark:bg-blue-700 text-white py-2 px-4 text-center text-xs font-bold uppercase tracking-widest animate-pulse">
          Action Required: Please complete your Face Enrollment to mark attendance.
        </div>
      )}
      <header className="bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 z-50 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-3">
              <Logo className="w-10 h-10 object-contain" />
              <div>
                <h1 className="text-lg font-bold text-neutral-900 dark:text-white leading-tight">MIT VPU</h1>
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-widest font-semibold">Autonomous Attendance</p>
              </div>
            </div>

            {userProfile && (
              <nav className="hidden lg:flex items-center gap-6">
                <Link to="/" className="text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Dashboard</Link>
                {userProfile.role === 'student' && (
                  <Link to="/enroll" className="text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5">
                    <User className="w-4 h-4" /> Face Enrollment
                  </Link>
                )}
                {userProfile.role === 'teacher' && (
                  <Link to="/attendance" className="text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5">
                    <Camera className="w-4 h-4" /> Start System
                  </Link>
                )}
                {userProfile.role === 'admin' && (
                  <Link to="/admin" className="text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5">
                    <Shield className="w-4 h-4" /> Admin
                  </Link>
                )}
              </nav>
            )}

            <div className="flex items-center gap-2 sm:gap-4">
              <ThemeToggle />
              {userProfile ? (
                <div className="flex items-center gap-3 pl-2 sm:pl-4 border-l border-neutral-200 dark:border-neutral-800">
                  <NotificationCenter userId={userProfile.uid} />
                  <div className="text-right hidden xl:block">
                    <p className="text-sm font-semibold text-neutral-900 dark:text-white">{userProfile.fullName}</p>
                    <p className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase font-bold">{userProfile.role} • {userProfile.rollNo}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-all"
                    title="Logout"
                  >
                    <LogOut className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all"
                >
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>

      <footer className="bg-white dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800 py-6 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            &copy; 2026 MIT Vishwaprayag University, Solapur. School of Computing, Business, Pharmacy & Design.
          </p>
        </div>
      </footer>
    </div>
  );
}
