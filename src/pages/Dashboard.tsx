import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, AttendanceRecord } from '../types';
import { Calendar, CheckCircle, Clock, AlertTriangle, User, MapPin } from 'lucide-react';
import { format, isAfter, parseISO } from 'date-fns';
import { cn } from '../lib/utils';

export default function Dashboard({ userProfile }: { userProfile: UserProfile }) {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ present: 0, late: 0, proxy: 0 });
  const [todayStatus, setTodayStatus] = useState<AttendanceRecord['status'] | 'absent' | null>(null);
  const [todaySummary, setTodaySummary] = useState({ present: 0, late: 0, proxy: 0 });

  useEffect(() => {
    const fetchAttendance = async () => {
      if (!userProfile) return;
      
      try {
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        let q;
        if (userProfile.role === 'student') {
          q = query(
            collection(db, 'attendance'),
            where('studentId', '==', userProfile.uid),
            orderBy('timestamp', 'desc'),
            limit(50)
          );
        } else {
          // Teacher/Admin see all records for their school
          q = query(
            collection(db, 'attendance'),
            where('school', '==', userProfile.school),
            orderBy('timestamp', 'desc'),
            limit(100)
          );
        }

        const querySnapshot = await getDocs(q);
        const fetchedRecords = querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) } as AttendanceRecord));
        setRecords(fetchedRecords);

        // Calculate stats and today's status/summary
        let foundToday = false;
        const newTodaySummary = { present: 0, late: 0, proxy: 0 };
        const newStats = fetchedRecords.reduce((acc, rec) => {
          if (rec.status === 'present') acc.present++;
          else if (rec.status === 'late') acc.late++;
          else if (rec.status === 'proxy_attempt') acc.proxy++;
          
          if (rec.date === todayStr) {
            if (rec.status === 'present') newTodaySummary.present++;
            else if (rec.status === 'late') newTodaySummary.late++;
            else if (rec.status === 'proxy_attempt') newTodaySummary.proxy++;

            if (userProfile.role === 'student' && !foundToday) {
              setTodayStatus(rec.status);
              foundToday = true;
            }
          }
          return acc;
        }, { present: 0, late: 0, proxy: 0 });
        
        if (userProfile.role === 'student' && !foundToday) {
          setTodayStatus('absent');
        }
        
        setStats(newStats);
        setTodaySummary(newTodaySummary);
      } catch (error) {
        console.error('Error fetching attendance:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAttendance();
  }, [userProfile]);

  const isBanned = userProfile.bannedUntil && isAfter(parseISO(userProfile.bannedUntil), new Date());

  return (
    <div className="space-y-8">
      {isBanned && (
        <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 rounded-xl p-4 flex items-center gap-4 text-red-700 dark:text-red-400">
          <AlertTriangle className="w-6 h-6 flex-shrink-0" />
          <div>
            <p className="font-bold">Account Banned</p>
            <p className="text-sm">Your account is temporarily banned due to a proxy attempt. Ban expires: {format(parseISO(userProfile.bannedUntil!), 'PPP')}</p>
          </div>
        </div>
      )}

      {userProfile.role === 'student' ? (
        todayStatus && (
          <div className={cn(
            "p-6 rounded-3xl border-2 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm transition-all animate-in fade-in slide-in-from-top-4 duration-500",
            todayStatus === 'present' ? "bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900/30 text-green-800 dark:text-green-400" :
            todayStatus === 'late' ? "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/30 text-amber-800 dark:text-amber-400" :
            todayStatus === 'absent' ? "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/30 text-red-800 dark:text-red-400" :
            "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/30 text-red-800 dark:text-red-400"
          )}>
            <div className="flex items-center gap-4">
              <div className={cn(
                "w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm",
                todayStatus === 'present' ? "bg-green-600 text-white" :
                todayStatus === 'late' ? "bg-amber-600 text-white" :
                "bg-red-600 text-white"
              )}>
                {todayStatus === 'present' ? <CheckCircle className="w-8 h-8" /> :
                 todayStatus === 'late' ? <Clock className="w-8 h-8" /> :
                 <AlertTriangle className="w-8 h-8" />}
              </div>
              <div>
                <h2 className="text-2xl font-bold">Today's Status: <span className="capitalize">{todayStatus.replace('_', ' ')}</span></h2>
                <p className="opacity-80 font-medium">{format(new Date(), 'EEEE, MMMM do')}</p>
              </div>
            </div>
            <div className="text-center md:text-right">
              <p className="text-sm font-bold uppercase tracking-widest opacity-60 mb-1">Current Session</p>
              <p className="text-lg font-bold">MIT VPU Autonomous System</p>
            </div>
          </div>
        )
      ) : (
        <div className="bg-blue-600 p-6 rounded-3xl text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-md">
              <Calendar className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">Today's Overview</h2>
              <p className="opacity-80 font-medium">{format(new Date(), 'EEEE, MMMM do')}</p>
            </div>
          </div>
          <div className="flex gap-8">
            <div className="text-center">
              <p className="text-3xl font-bold">{todaySummary.present}</p>
              <p className="text-xs font-bold uppercase tracking-widest opacity-60">Present</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-bold">{todaySummary.late}</p>
              <p className="text-xs font-bold uppercase tracking-widest opacity-60">Late</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-bold text-red-200">{todaySummary.proxy}</p>
              <p className="text-xs font-bold uppercase tracking-widest opacity-60">Proxy</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl shadow-sm border border-neutral-200 dark:border-neutral-800 flex items-center gap-4">
          <div className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center",
            userProfile.faceDescriptor ? "bg-blue-50 dark:bg-blue-900/20" : "bg-red-50 dark:bg-red-900/20"
          )}>
            <User className={cn("w-6 h-6", userProfile.faceDescriptor ? "text-blue-600 dark:text-blue-400" : "text-red-600 dark:text-red-400")} />
          </div>
          <div>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">Face Enrollment</p>
            <p className={cn("text-lg font-bold", userProfile.faceDescriptor ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400")}>
              {userProfile.faceDescriptor ? "Enrolled" : "Missing"}
            </p>
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl shadow-sm border border-neutral-200 dark:border-neutral-800 flex items-center gap-4">
          <div className="w-12 h-12 bg-green-50 dark:bg-green-900/20 rounded-xl flex items-center justify-center">
            <CheckCircle className="w-6 h-6 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">Present Days</p>
            <p className="text-2xl font-bold text-neutral-900 dark:text-white">{stats.present}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl shadow-sm border border-neutral-200 dark:border-neutral-800 flex items-center gap-4">
          <div className="w-12 h-12 bg-amber-50 dark:bg-amber-900/20 rounded-xl flex items-center justify-center">
            <Clock className="w-6 h-6 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">Late Arrivals</p>
            <p className="text-2xl font-bold text-neutral-900 dark:text-white">{stats.late}</p>
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl shadow-sm border border-neutral-200 dark:border-neutral-800 flex items-center gap-4">
          <div className="w-12 h-12 bg-red-50 dark:bg-red-900/20 rounded-xl flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-400" />
          </div>
          <div>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">Proxy Attempts</p>
            <p className="text-2xl font-bold text-neutral-900 dark:text-white">{stats.proxy}</p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-neutral-900 rounded-2xl shadow-sm border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex justify-between items-center bg-neutral-50/50 dark:bg-neutral-800/50">
          <h3 className="font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Attendance History
          </h3>
          <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Last 50 Records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800">
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Date</th>
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Time</th>
                {userProfile.role !== 'student' && <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Student</th>}
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-neutral-400 dark:text-neutral-500">Loading records...</td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-neutral-400 dark:text-neutral-500">No records found</td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors">
                    <td className="px-6 py-4 text-sm text-neutral-900 dark:text-white font-medium">{format(parseISO(record.timestamp), 'PPP')}</td>
                    <td className="px-6 py-4 text-sm text-neutral-500 dark:text-neutral-400">{format(parseISO(record.timestamp), 'p')}</td>
                    {userProfile.role !== 'student' && (
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 bg-blue-50 dark:bg-blue-900/30 rounded-full flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold text-xs">
                            {record.rollNo.slice(-2)}
                          </div>
                          <span className="text-sm font-medium text-neutral-900 dark:text-white">{record.rollNo}</span>
                        </div>
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <span className={cn(
                        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide",
                        record.status === 'present' ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400" :
                        record.status === 'late' ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400" :
                        "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                      )}>
                        {record.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
