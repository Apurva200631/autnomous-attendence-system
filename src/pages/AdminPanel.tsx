import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, updateDoc, deleteDoc, query, orderBy, setDoc } from 'firebase/firestore';
import { db, sendNotification } from '../firebase';
import { UserProfile, School, UserRole } from '../types';
import { Shield, User, Trash2, Ban, CheckCircle, Search, Filter, Mail, Phone, KeyRound, Users, GraduationCap, FileSpreadsheet, Calendar, LayoutDashboard } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { format, isAfter, parseISO } from 'date-fns';
import { cn } from '../lib/utils';
import TimetableManager from '../components/TimetableManager';
import ExcelReportGenerator from '../components/ExcelReportGenerator';
import ManualAttendanceManager from '../components/ManualAttendanceManager';
import DashboardOverview from '../components/DashboardOverview';

export default function AdminPanel({ userProfile }: { userProfile: UserProfile }) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState<UserRole | 'all'>('all');
  const [filterSchool, setFilterSchool] = useState<School | 'all'>('all');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'users' | 'timetable' | 'reports' | 'attendance'>('dashboard');

  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<UserProfile>>({});
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserData, setNewUserData] = useState<Partial<UserProfile>>({
    role: 'student',
    school: 'computing',
    isPasswordChanged: false
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [usersSnap, attendanceSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), orderBy('fullName', 'asc'))),
          getDocs(collection(db, 'attendance'))
        ]);
        
        setUsers(usersSnap.docs.map(doc => doc.data() as UserProfile));
        setAttendance(attendanceSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      } catch (error) {
        console.error('Error fetching admin data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const handleBan = async (userId: string, isBanned: boolean) => {
    try {
      const banDate = isBanned ? null : format(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), 'yyyy-MM-ddTHH:mm:ss');
      await updateDoc(doc(db, 'users', userId), {
        bannedUntil: banDate
      });
      setUsers(users.map(u => u.uid === userId ? { ...u, bannedUntil: banDate || undefined } : u));
      toast.success(isBanned ? 'User unbanned!' : 'User banned for 3 days!');
      
      sendNotification({
        userId,
        title: isBanned ? 'Account Unbanned' : 'Account Suspended',
        message: isBanned 
          ? 'Your account has been unbanned by an administrator. You can now access the system again.'
          : 'Your account has been suspended for 3 days by an administrator.',
        type: isBanned ? 'success' : 'error'
      });
    } catch (error) {
      toast.error('Failed to update ban status');
    }
  };

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      setUsers(users.map(u => u.uid === userId ? { ...u, role: newRole } : u));
      toast.success(`Role updated to ${newRole}`);
      
      sendNotification({
        userId,
        title: 'Role Updated',
        message: `Your account role has been updated to ${newRole} by an administrator.`,
        type: 'info'
      });
    } catch (error) {
      toast.error('Failed to update role');
    }
  };

  const handleResetPassword = async (userId: string) => {
    // In a real app, this would send a password reset email
    // For this demo, we'll just reset the isPasswordChanged flag
    try {
      await updateDoc(doc(db, 'users', userId), { isPasswordChanged: false });
      toast.success('User will be asked to change password on next login');
      
      sendNotification({
        userId,
        title: 'Password Reset Required',
        message: 'An administrator has requested a password reset for your account. You will be prompted to set a new password on your next login.',
        type: 'warning'
      });
    } catch (error) {
      toast.error('Failed to reset password status');
    }
  };

  const handleDelete = async (userId: string) => {
    if (!window.confirm('Are you sure you want to delete this user?')) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
      setUsers(users.filter(u => u.uid !== userId));
      toast.success('User deleted!');
    } catch (error) {
      toast.error('Failed to delete user');
    }
  };

  const handleUpdateUser = async (userId: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), editData);
      setUsers(users.map(u => u.uid === userId ? { ...u, ...editData } : u));
      setEditingUser(null);
      toast.success('User updated successfully');
      
      sendNotification({
        userId,
        title: 'Profile Updated',
        message: 'Your account details (batch/parent info) have been updated by an administrator.',
        type: 'info'
      });
    } catch (error) {
      toast.error('Failed to update user');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserData.rollNo || !newUserData.fullName || !newUserData.email) {
      toast.error('Please fill in all required fields');
      return;
    }

    try {
      // For new users, we create a placeholder document. 
      // They will "sign up" via OTP which will link their Auth UID to this rollNo.
      // In this demo, we'll use rollNo as a temporary ID if UID isn't available yet.
      const tempId = `temp_${newUserData.rollNo}`;
      await setDoc(doc(db, 'users', tempId), {
        ...newUserData,
        uid: tempId, // Will be updated when they first log in
        rollNo: newUserData.rollNo.toLowerCase().trim(),
        isPasswordChanged: false
      });
      
      toast.success('User pre-registered successfully');
      setShowAddUser(false);
      setNewUserData({ role: 'student', school: 'computing', isPasswordChanged: false });
      // Refresh list
      const snapshot = await getDocs(query(collection(db, 'users'), orderBy('fullName')));
      setUsers(snapshot.docs.map(doc => doc.data() as UserProfile));
    } catch (error) {
      toast.error('Failed to add user');
    }
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.fullName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         u.rollNo.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = filterRole === 'all' || u.role === filterRole;
    const matchesSchool = filterSchool === 'all' || u.school === filterSchool;
    return matchesSearch && matchesRole && matchesSchool;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900 dark:text-white">Admin Control Center</h1>
          <p className="text-neutral-500 dark:text-neutral-400 mt-1">Manage users, schedules, and system reports.</p>
        </div>
        <div className="flex bg-white dark:bg-neutral-900 p-1 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-x-auto max-w-full">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={cn(
              "px-4 py-2 text-sm font-bold rounded-lg transition-all whitespace-nowrap",
              activeTab === 'dashboard' ? "bg-blue-600 text-white shadow-md" : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            )}
          >
            Dashboard
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={cn(
              "px-4 py-2 text-sm font-bold rounded-lg transition-all",
              activeTab === 'users' ? "bg-blue-600 text-white shadow-md" : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            )}
          >
            Users
          </button>
          <button
            onClick={() => setActiveTab('timetable')}
            className={cn(
              "px-4 py-2 text-sm font-bold rounded-lg transition-all",
              activeTab === 'timetable' ? "bg-blue-600 text-white shadow-md" : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            )}
          >
            Timetable
          </button>
          <button
            onClick={() => setActiveTab('attendance')}
            className={cn(
              "px-4 py-2 text-sm font-bold rounded-lg transition-all",
              activeTab === 'attendance' ? "bg-blue-600 text-white shadow-md" : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            )}
          >
            Attendance
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className={cn(
              "px-4 py-2 text-sm font-bold rounded-lg transition-all",
              activeTab === 'reports' ? "bg-blue-600 text-white shadow-md" : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            )}
          >
            Reports
          </button>
        </div>
      </div>
      
      {activeTab === 'dashboard' && <DashboardOverview users={users} attendance={attendance} />}
      {activeTab === 'timetable' && <TimetableManager />}
      {activeTab === 'attendance' && <ManualAttendanceManager />}
      {activeTab === 'reports' && (
        <div className="max-w-2xl mx-auto">
          <ExcelReportGenerator />
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-white dark:bg-neutral-900 p-8 rounded-3xl shadow-xl border border-neutral-200 dark:border-neutral-800">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
            <div>
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <Shield className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                User Management
              </h2>
              <p className="text-neutral-500 dark:text-neutral-400">Manage students, teachers, and system access.</p>
            </div>
            <div className="flex flex-wrap gap-4 w-full md:w-auto">
              <button
                onClick={() => setShowAddUser(true)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition-all shadow-md"
              >
                <Users className="w-4 h-4" /> Add User
              </button>
              <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <input
                type="text"
                placeholder="Search name or roll no..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 transition-all outline-none"
              />
            </div>
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value as any)}
              className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 transition-all outline-none"
            >
              <option value="all">All Roles</option>
              <option value="student">Students</option>
              <option value="teacher">Teachers</option>
              <option value="admin">Admins</option>
            </select>
            <select
              value={filterSchool}
              onChange={(e) => setFilterSchool(e.target.value as any)}
              className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 transition-all outline-none"
            >
              <option value="all">All Schools</option>
              <option value="computing">Computing</option>
              <option value="business">Business</option>
              <option value="pharmacy">Pharmacy</option>
              <option value="design">Design</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          {showAddUser && (
            <div className="mb-8 p-6 bg-blue-50 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-900/30 animate-in fade-in slide-in-from-top-4">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-blue-900 dark:text-blue-300 flex items-center gap-2">
                  <Users className="w-5 h-5" /> Register New User
                </h3>
                <button onClick={() => setShowAddUser(false)} className="text-blue-400 hover:text-blue-600 dark:hover:text-blue-200">✕</button>
              </div>
              <form onSubmit={handleAddUser} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  type="text"
                  placeholder="Full Name"
                  className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg"
                  value={newUserData.fullName || ''}
                  onChange={e => setNewUserData({ ...newUserData, fullName: e.target.value })}
                  required
                />
                <input
                  type="text"
                  placeholder="Roll No / ID"
                  className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg"
                  value={newUserData.rollNo || ''}
                  onChange={e => setNewUserData({ ...newUserData, rollNo: e.target.value })}
                  required
                />
                <input
                  type="email"
                  placeholder="College Email"
                  className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg"
                  value={newUserData.email || ''}
                  onChange={e => setNewUserData({ ...newUserData, email: e.target.value })}
                  required
                />
                <select
                  className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg"
                  value={newUserData.role}
                  onChange={e => setNewUserData({ ...newUserData, role: e.target.value as any })}
                >
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                  <option value="admin">Admin</option>
                </select>
                <select
                  className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg"
                  value={newUserData.school}
                  onChange={e => setNewUserData({ ...newUserData, school: e.target.value as any })}
                >
                  <option value="computing">Computing</option>
                  <option value="business">Business</option>
                  <option value="pharmacy">Pharmacy</option>
                  <option value="design">Design</option>
                </select>
                <input
                  type="text"
                  placeholder="Batch (Optional)"
                  className="px-4 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg"
                  value={newUserData.batch || ''}
                  onChange={e => setNewUserData({ ...newUserData, batch: e.target.value })}
                />
                <div className="md:col-span-3 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowAddUser(false)} className="px-6 py-2 text-neutral-500 dark:text-neutral-400 font-bold">Cancel</button>
                  <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg font-bold shadow-md hover:bg-blue-700">Register User</button>
                </div>
              </form>
            </div>
          )}
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-800">
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">User</th>
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Roll No / ID</th>
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Role</th>
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Face Data</th>
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-neutral-400 dark:text-neutral-500">Loading users...</td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-neutral-400 dark:text-neutral-500">No users found</td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isBanned = user.bannedUntil && isAfter(parseISO(user.bannedUntil), new Date());
                  return (
                    <tr key={user.uid} className="hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors">
                      <td className="px-6 py-4">
                        {editingUser === user.uid ? (
                          <div className="space-y-2 min-w-[200px]">
                            <input
                              type="text"
                              className="text-xs bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded px-2 py-1 w-full"
                              placeholder="Full Name"
                              value={editData.fullName || ''}
                              onChange={e => setEditData({ ...editData, fullName: e.target.value })}
                            />
                            <input
                              type="text"
                              className="text-xs bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded px-2 py-1 w-full"
                              placeholder="Batch"
                              value={editData.batch || ''}
                              onChange={e => setEditData({ ...editData, batch: e.target.value })}
                            />
                            <input
                              type="email"
                              className="text-xs bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded px-2 py-1 w-full"
                              placeholder="Parent Email"
                              value={editData.parentEmail || ''}
                              onChange={e => setEditData({ ...editData, parentEmail: e.target.value })}
                            />
                            <div className="flex gap-1">
                              <button onClick={() => handleUpdateUser(user.uid)} className="text-[10px] bg-blue-600 text-white px-2 py-1 rounded font-bold">Save</button>
                              <button onClick={() => setEditingUser(null)} className="text-[10px] bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300 px-2 py-1 rounded font-bold">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/40 rounded-full flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold">
                              {user.fullName.charAt(0)}
                            </div>
                            <div>
                              <p className="text-sm font-bold text-neutral-900 dark:text-white">{user.fullName}</p>
                              <p className="text-xs text-neutral-500 dark:text-neutral-400">{user.email}</p>
                              {user.batch && <p className="text-[10px] text-blue-600 dark:text-blue-400 font-bold mt-0.5 uppercase tracking-wider">Batch: {user.batch}</p>}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{user.rollNo}</span>
                          {user.parentEmail && (
                            <span className="text-[10px] text-neutral-400 mt-1 flex items-center gap-1">
                              <Mail className="w-3 h-3" /> {user.parentEmail}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <select
                          value={user.role}
                          onChange={(e) => handleRoleChange(user.uid, e.target.value as UserRole)}
                          className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-widest bg-transparent border-none focus:ring-0 cursor-pointer"
                        >
                          <option value="student">Student</option>
                          <option value="teacher">Teacher</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide",
                          user.faceDescriptor ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400" : "bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-500"
                        )}>
                          {user.faceDescriptor ? "Enrolled" : "Pending"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide",
                          isBanned ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400" : "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                        )}>
                          {isBanned ? "Banned" : "Active"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => {
                            setEditingUser(user.uid);
                            setEditData({ fullName: user.fullName, batch: user.batch, parentEmail: user.parentEmail });
                          }}
                          className="p-2 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all"
                          title="Edit User Details"
                        >
                          <User className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => handleResetPassword(user.uid)}
                          className="p-2 text-blue-600 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all"
                          title="Reset Password Status"
                        >
                          <KeyRound className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => handleBan(user.uid, !!isBanned)}
                          className={cn(
                            "p-2 rounded-lg transition-all",
                            isBanned ? "text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20" : "text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20"
                          )}
                          title={isBanned ? "Unban User" : "Ban User"}
                        >
                          {isBanned ? <CheckCircle className="w-5 h-5" /> : <Ban className="w-5 h-5" />}
                        </button>
                        <button
                          onClick={() => handleDelete(user.uid)}
                          className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all"
                          title="Delete User"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    )}
  </div>
);
}
