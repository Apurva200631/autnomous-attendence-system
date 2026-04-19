import React, { useState, useEffect } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInWithPopup, 
  GoogleAuthProvider 
} from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { doc, setDoc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, Lock, User, Mail, Chrome, KeyRound, ArrowRight } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { UserRole, School, UserProfile } from '../types';

import Logo from '../components/Logo';

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [step, setStep] = useState<'roll' | 'otp' | 'password'>('roll');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [fullName, setFullName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [school, setSchool] = useState<School>('computing');
  const [loading, setLoading] = useState(false);
  const [isFirebaseHealthy, setIsFirebaseHealthy] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const checkConnection = async () => {
      try {
        const { getDocFromServer, doc } = await import('firebase/firestore');
        await getDocFromServer(doc(db, 'test', 'connection'));
        setIsFirebaseHealthy(true);
      } catch (error: any) {
        if (error.message?.includes('the client is offline')) {
          setIsFirebaseHealthy(false);
        }
      }
    };
    checkConnection();
  }, []);

  const deriveEmail = (roll: string) => {
    const cleanRoll = roll.toLowerCase().trim();
    return `${cleanRoll}@mitvpu.ac.in`;
  };

  const handleRollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const derivedEmail = deriveEmail(rollNo);
    setEmail(derivedEmail);

    try {
      // Check if user exists via server API to avoid permission issues before login
      const checkResponse = await fetch('/api/check-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rollNo: rollNo.toLowerCase().trim() })
      });
      const { exists } = await checkResponse.json();
      
      if (!exists) {
        if (isLogin) {
          toast.error('No account found for this Roll No. Please sign up.');
          setLoading(false);
          return;
        }
        // Signup flow: Send OTP
        const response = await fetch('/api/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rollNo: rollNo.toLowerCase().trim(), email: derivedEmail })
        });
        if (response.ok) {
          toast.success('OTP sent to your college email!');
          setStep('otp');
        } else {
          toast.error('Failed to send OTP');
        }
      } else {
        // For demo: we'll assume if they exist, we check if they need OTP or password
        // In a real app, the server would return this info
        if (rollNo.toLowerCase().trim() === 'admin') {
          setStep('password'); // Admin usually has a password set
        } else {
          setStep('otp'); // Default to OTP for others if not sure
        }
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rollNo: rollNo.toLowerCase().trim(), otp })
      });

      if (response.ok) {
        toast.success('OTP Verified!');
        const tempPass = 'MITVPU@TEMP123';
        try {
          if (!isLogin) {
            const userCredential = await createUserWithEmailAndPassword(auth, email, tempPass);
            await setDoc(doc(db, 'users', userCredential.user.uid), {
              uid: userCredential.user.uid,
              email,
              role,
              school,
              fullName,
              rollNo: rollNo.toLowerCase().trim(),
              isPasswordChanged: false,
            });
          } else {
            // Sign in with temp pass if they exist but haven't changed password
            try {
              await signInWithEmailAndPassword(auth, email, tempPass);
            } catch (err: any) {
              if (err.code === 'auth/user-not-found') {
                await createUserWithEmailAndPassword(auth, email, tempPass);
              } else {
                throw err;
              }
            }
          }
          navigate('/change-password');
        } catch (err: any) {
          toast.error(err.message);
        }
      } else {
        const data = await response.json();
        toast.error(data.error || 'Invalid OTP');
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      toast.success('Welcome back!');
      navigate('/');
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      try {
        const docSnap = await getDoc(doc(db, 'users', user.uid));
        if (!docSnap.exists()) {
          await setDoc(doc(db, 'users', user.uid), {
            uid: user.uid,
            email: user.email,
            role: 'student',
            school: 'computing',
            fullName: user.displayName || 'New Student',
            rollNo: 'G-' + user.uid.slice(0, 5),
            isPasswordChanged: true,
          });
        }
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
      
      toast.success('Signed in with Google!');
      navigate('/');
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-12 transition-all duration-300">
      <div className="bg-white dark:bg-neutral-900 p-8 rounded-2xl shadow-xl border border-neutral-200 dark:border-neutral-800">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-white dark:bg-neutral-800 rounded-full mb-4 shadow-sm border border-neutral-100 dark:border-neutral-700 overflow-hidden p-2">
            <Logo className="w-full h-full object-contain" />
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 dark:text-white">MIT Vishwaprayag University</h2>
          <p className="text-neutral-500 dark:text-neutral-400 mt-1">Autonomous Attendance System</p>
          {!isFirebaseHealthy && (
            <div className="mt-4 p-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 rounded-lg text-red-600 dark:text-red-400 text-xs font-bold flex items-center justify-center gap-2">
              <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              Firebase Connection Error
            </div>
          )}
        </div>

        {step === 'roll' && (
          <form onSubmit={handleRollSubmit} className="space-y-4">
            {!isLogin && (
              <>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                      placeholder="John Doe"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                      <option value="student">Student</option>
                      <option value="teacher">Teacher</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">School</label>
                    <select
                      value={school}
                      onChange={(e) => setSchool(e.target.value as School)}
                      className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                      <option value="computing">Computing</option>
                      <option value="business">Business</option>
                      <option value="pharmacy">Pharmacy</option>
                      <option value="design">Design</option>
                    </select>
                  </div>
                </div>
              </>
            )}
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Roll Number / ID</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  required
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="e.g. scfu425022"
                />
              </div>
              <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">Email will be: {rollNo ? deriveEmail(rollNo) : 'rollno@mitvpu.ac.in'}</p>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? 'Processing...' : 'Continue'} <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleOtpVerify} className="space-y-4">
            <div className="text-center mb-4">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">Enter the 6-digit OTP sent to</p>
              <p className="font-bold text-neutral-900 dark:text-white">{email}</p>
            </div>
            <div>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="w-full text-center text-2xl tracking-[1em] font-mono py-3 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="000000"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify OTP'}
            </button>
            <button
              type="button"
              onClick={() => setStep('roll')}
              className="w-full text-sm text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            >
              Back to Roll Number
            </button>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div className="text-center mb-4">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">Welcome back,</p>
              <p className="font-bold text-neutral-900 dark:text-white">{rollNo.toUpperCase()}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="••••••••"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setStep('roll')}
              className="w-full text-sm text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            >
              Use different Roll Number
            </button>
          </form>
        )}

        <div className="mt-6">
          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-neutral-200 dark:border-neutral-700"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-white dark:bg-neutral-900 text-neutral-500">Or continue with</span>
            </div>
          </div>

          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 font-medium hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-all disabled:opacity-50"
          >
            <Chrome className="w-5 h-5 text-blue-600" />
            Google Account
          </button>
        </div>

        <div className="mt-6 text-center">
          <button
            onClick={() => {
              setIsLogin(!isLogin);
              setStep('roll');
            }}
            className="text-sm text-blue-600 dark:text-blue-400 hover:underline font-medium"
          >
            {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
