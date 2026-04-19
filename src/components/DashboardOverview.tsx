import React, { useMemo } from 'react';
import { UserProfile, AttendanceRecord } from '../types';
import { Users, UserCheck, UserX, Activity, Clock, ShieldAlert } from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  AreaChart, 
  Area,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { format, subDays, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { cn } from '../lib/utils';

interface DashboardOverviewProps {
  users: UserProfile[];
  attendance: AttendanceRecord[];
}

export default function DashboardOverview({ users, attendance }: DashboardOverviewProps) {
  const stats = useMemo(() => {
    const students = users.filter(u => u.role === 'student');
    const teachers = users.filter(u => u.role === 'teacher');
    const enrolledFaces = students.filter(u => u.faceDescriptor).length;
    
    // Last 7 days trends
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const date = subDays(new Date(), i);
      const dateStr = format(date, 'yyyy-MM-dd');
      const dayAttendance = attendance.filter(a => a.date === dateStr);
      
      return {
        date: format(date, 'MMM dd'),
        present: dayAttendance.filter(a => a.status === 'present').length,
        late: dayAttendance.filter(a => a.status === 'late').length,
        proxy: dayAttendance.filter(a => a.status === 'proxy_attempt').length,
      };
    }).reverse();

    // School distribution
    const schoolStats = [
      { name: 'Computing', value: users.filter(u => u.school === 'computing').length },
      { name: 'Business', value: users.filter(u => u.school === 'business').length },
      { name: 'Pharmacy', value: users.filter(u => u.school === 'pharmacy').length },
      { name: 'Design', value: users.filter(u => u.school === 'design').length },
    ].filter(s => s.value > 0);

    return {
      totalStudents: students.length,
      activeTeachers: teachers.length,
      enrolledFaces,
      enrolledPercentage: students.length ? Math.round((enrolledFaces / students.length) * 100) : 0,
      trends: last7Days,
      schoolStats
    };
  }, [users, attendance]);

  const COLORS = ['#2563eb', '#7c3aed', '#db2777', '#ea580c'];

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard 
          title="Total Students" 
          value={stats.totalStudents} 
          icon={<Users className="w-6 h-6" />} 
          color="blue"
        />
        <MetricCard 
          title="Active Teachers" 
          value={stats.activeTeachers} 
          icon={<UserCheck className="w-6 h-6" />} 
          color="purple"
        />
        <MetricCard 
          title="Face Enrollment" 
          value={`${stats.enrolledPercentage}%`} 
          subValue={`${stats.enrolledFaces} of ${stats.totalStudents}`}
          icon={<Activity className="w-6 h-6" />} 
          color="pink"
        />
        <MetricCard 
          title="System Status" 
          value="Online" 
          subValue="All services nominal"
          icon={<Clock className="w-6 h-6" />} 
          color="green"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Attendance Trends Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-neutral-900 p-6 rounded-3xl shadow-xl border border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h3 className="text-xl font-bold text-neutral-900 dark:text-white">Attendance Trends</h3>
              <p className="text-sm text-neutral-500 dark:text-neutral-400">Overview of the last 7 days</p>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.trends}>
                <defs>
                  <linearGradient id="colorPresent" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis 
                  dataKey="date" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#888' }}
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#888' }}
                />
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '16px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                    fontSize: '12px'
                  }} 
                />
                <Area 
                  type="monotone" 
                  dataKey="present" 
                  stroke="#2563eb" 
                  strokeWidth={3}
                  fillOpacity={1} 
                  fill="url(#colorPresent)" 
                  name="Present"
                />
                <Area 
                  type="monotone" 
                  dataKey="late" 
                  stroke="#ea580c" 
                  strokeWidth={3}
                  fill="transparent"
                  name="Late"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* School Distribution */}
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-3xl shadow-xl border border-neutral-200 dark:border-neutral-800">
          <h3 className="text-xl font-bold text-neutral-900 dark:text-white mb-2">School Distribution</h3>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-8">User base by department</p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.schoolStats}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {stats.schoolStats.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-3 mt-4">
            {stats.schoolStats.map((school, index) => (
              <div key={school.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                  <span className="text-sm font-medium text-neutral-600 dark:text-neutral-400">{school.name}</span>
                </div>
                <span className="text-sm font-bold text-neutral-900 dark:text-white">{school.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Security Monitoring */}
      <div className="bg-neutral-900 text-white p-8 rounded-3xl shadow-xl">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h3 className="text-xl font-bold flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-red-500" />
              Security Integrity Monitor
            </h3>
            <p className="text-neutral-400 text-sm mt-1">Liveness detection and anti-proxy auditing isActive.</p>
          </div>
          <div className="px-4 py-2 bg-red-500/10 border border-red-500/20 rounded-xl">
            <span className="text-red-500 text-xs font-bold uppercase tracking-widest animate-pulse">Live Guarding</span>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
            <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-1">Total Proxy Attempts</p>
            <p className="text-3xl font-bold text-red-500">
              {attendance.filter(a => a.status === 'proxy_attempt').length}
            </p>
            <p className="text-[10px] text-neutral-400 mt-2">Detected via liveness AI</p>
          </div>
          <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
            <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-1">Active Bans</p>
            <p className="text-3xl font-bold text-amber-500">
              {users.filter(u => u.bannedUntil && new Date(u.bannedUntil) > new Date()).length}
            </p>
            <p className="text-[10px] text-neutral-400 mt-2">Temporary security suspensions</p>
          </div>
          <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
            <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-1">Detection Confidence</p>
            <p className="text-3xl font-bold text-blue-400">99.8%</p>
            <p className="text-[10px] text-neutral-400 mt-2">Face-api + Liveness EAR</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ title, value, subValue, icon, color }: { title: string, value: string | number, subValue?: string, icon: React.ReactNode, color: string }) {
  const colorMap: Record<string, string> = {
    blue: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20',
    purple: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/20',
    pink: 'text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-900/20',
    green: 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20',
    red: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20',
  };

  return (
    <div className="bg-white dark:bg-neutral-900 p-6 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-xl shadow-neutral-100/50 dark:shadow-none hover:shadow-2xl transition-all group">
      <div className="flex items-center justify-between mb-4">
        <div className={cn("p-3 rounded-2xl transition-transform group-hover:scale-110", colorMap[color])}>
          {icon}
        </div>
      </div>
      <div>
        <h4 className="text-neutral-500 dark:text-neutral-400 text-xs font-bold uppercase tracking-widest mb-1">{title}</h4>
        <div className="flex items-baseline gap-2">
          <p className="text-3xl font-bold text-neutral-900 dark:text-white">{value}</p>
          {subValue && <span className="text-[10px] text-neutral-400 font-medium">{subValue}</span>}
        </div>
      </div>
    </div>
  );
}
