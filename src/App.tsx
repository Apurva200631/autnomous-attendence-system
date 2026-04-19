import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { UserProfile } from './types';
import { Toaster, toast } from 'react-hot-toast';

// Components
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import AttendanceCapture from './pages/AttendanceCapture';
import AdminPanel from './pages/AdminPanel';
import ChangePassword from './pages/ChangePassword';
import FaceEnrollment from './pages/FaceEnrollment';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const docRef = doc(db, 'users', currentUser.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setUserProfile(docSnap.data() as UserProfile);
          } else {
            // New user (should be handled by admin, but for demo let's create a default)
            const isAdminEmail = currentUser.email === 'apurvnimbarge800@gmail.com';
            const isAdminRoll = currentUser.email?.startsWith('admin@');
            const isSystemAdmin = isAdminEmail || isAdminRoll;

            const newUserProfile: UserProfile = {
              uid: currentUser.uid,
              email: currentUser.email || '',
              role: isSystemAdmin ? 'admin' : 'student',
              rollNo: isAdminRoll ? 'admin' : (isAdminEmail ? 'ADMIN001' : 'scfu001'),
              school: 'computing',
              fullName: currentUser.displayName || (isSystemAdmin ? 'System Admin' : 'New Student'),
              isPasswordChanged: isSystemAdmin, // Admin doesn't need to change password immediately
            };
            await setDoc(docRef, newUserProfile);
            setUserProfile(newUserProfile);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
          toast.error('Failed to load user profile. Please check your connection.');
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <Router>
      <Toaster position="top-right" />
      <Layout userProfile={userProfile}>
        <Routes>
          <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
          
          {/* Protected Routes */}
          <Route path="/" element={
            user ? (
              userProfile?.isPasswordChanged ? <Dashboard userProfile={userProfile} /> : <Navigate to="/change-password" />
            ) : <Navigate to="/login" />
          } />
          
          <Route path="/change-password" element={
            user ? <ChangePassword userProfile={userProfile} /> : <Navigate to="/login" />
          } />

          <Route path="/enroll" element={
            user ? <FaceEnrollment userProfile={userProfile} /> : <Navigate to="/login" />
          } />

          <Route path="/attendance" element={
            user && (userProfile?.role === 'teacher' || userProfile?.role === 'admin') ? (
              <AttendanceCapture userProfile={userProfile} />
            ) : <Navigate to="/" />
          } />

          <Route path="/admin" element={
            user && userProfile?.role === 'admin' ? (
              <AdminPanel userProfile={userProfile} />
            ) : <Navigate to="/" />
          } />

          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Layout>
    </Router>
  );
}
