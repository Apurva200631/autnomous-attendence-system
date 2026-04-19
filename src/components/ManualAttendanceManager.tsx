import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, updateDoc, doc, orderBy, limit } from 'firebase/firestore';
import { db, sendNotification } from '../firebase';
import { UserProfile, AttendanceRecord } from '../types';
import { Search, Calendar, User, Clock, CheckCircle, AlertCircle, Save, Trash2, PlusCircle } from 'lucide-react';
import { format, parseISO, startOfDay, endOfDay } from 'date-fns';
import { toast } from 'react-hot-toast';
import { cn } from '../lib/utils';

export default function ManualAttendanceManager() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  
  const [newRecord, setNewRecord] = useState<Partial<AttendanceRecord>>({
    status: 'present',
    timestamp: new Date().toISOString()
  });

  useEffect(() => {
    const fetchUsers = async () => {
      if (searchTerm.length < 2) {
        setUsers([]);
        return;
      }
      const q = query(
        collection(db, 'users'),
        where('role', '==', 'student'),
        orderBy('fullName'),
        limit(5)
      );
      // Note: Full-text search isn't native to Firestore, we'll do simple prefix or client-side if small
      // For now, let's just fetch some students to pick from.
      const snapshot = await getDocs(q);
      const fetched = snapshot.docs.map(doc => doc.data() as UserProfile);
      setUsers(fetched.filter(u => 
        u.fullName.toLowerCase().includes(searchTerm.toLowerCase()) || 
        u.rollNo.toLowerCase().includes(searchTerm.toLowerCase())
      ));
    };

    const timer = setTimeout(fetchUsers, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (selectedUser && selectedDate) {
      fetchRecords();
    }
  }, [selectedUser, selectedDate]);

  const fetchRecords = async () => {
    if (!selectedUser) return;
    setLoading(true);
    try {
      const q = query(
        collection(db, 'attendance'),
        where('studentId', '==', selectedUser.uid),
        where('date', '==', selectedDate)
      );
      const snapshot = await getDocs(q);
      const fetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AttendanceRecord));
      setRecords(fetched);
    } catch (error) {
      console.error('Error fetching records:', error);
      toast.error('Failed to fetch attendance records');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRecord = async (record: AttendanceRecord | Partial<AttendanceRecord>) => {
    if (!selectedUser) return;
    
    try {
      const data = {
        ...record,
        studentId: selectedUser.uid,
        rollNo: selectedUser.rollNo,
        date: selectedDate,
        school: selectedUser.school,
        batch: selectedUser.batch || 'Unassigned',
        timestamp: record.timestamp || new Date().toISOString(),
      };

      if (record.id) {
        const { id, ...updateData } = data;
        await updateDoc(doc(db, 'attendance', id), updateData);
        toast.success('Attendance record updated');
      } else {
        await addDoc(collection(db, 'attendance'), data);
        toast.success('Attendance record added');
        setShowAddForm(false);
      }
      
      fetchRecords();
      
      sendNotification({
        userId: selectedUser.uid,
        title: 'Attendance Manually Updated',
        message: `An administrator has manually ${record.id ? 'updated' : 'added'} an attendance record for you on ${selectedDate}. Status: ${data.status}`,
        type: 'info'
      });
    } catch (error) {
      console.error('Error saving record:', error);
      toast.error('Failed to save attendance record');
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-3xl shadow-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
      <div className="p-8 border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-800/50">
        <h2 className="text-2xl font-bold text-neutral-900 dark:text-white flex items-center gap-2 mb-6">
          <Calendar className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          Manual Attendance Entry
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="relative">
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-widest mb-2">Search Student</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <input
                type="text"
                placeholder="Name or Roll Number..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
            {users.length > 0 && !selectedUser && (
              <div className="absolute z-10 w-full mt-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-lg overflow-hidden animate-in fade-in slide-in-from-top-2">
                {users.map(user => (
                  <button
                    key={user.uid}
                    onClick={() => {
                      setSelectedUser(user);
                      setSearchTerm('');
                      setUsers([]);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-blue-50 dark:hover:bg-blue-900/20 flex items-center gap-3 transition-colors border-b border-neutral-100 dark:border-neutral-800 last:border-0"
                  >
                    <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/40 rounded-full flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold text-xs uppercase">
                      {user.fullName.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-neutral-900 dark:text-white">{user.fullName}</p>
                      <p className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium uppercase tracking-wider">{user.rollNo} • {user.school}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-widest mb-2">Select Date</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all [color-scheme:dark]"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="p-8">
        {!selectedUser ? (
          <div className="text-center py-12 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border-2 border-dashed border-neutral-200 dark:border-neutral-700">
            <User className="w-12 h-12 text-neutral-300 dark:text-neutral-700 mx-auto mb-4" />
            <p className="text-neutral-500 dark:text-neutral-400 font-medium">Select a student and date to manage attendance.</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 bg-blue-50 dark:bg-blue-900/20 rounded-2xl border border-blue-100 dark:border-blue-900/30">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center text-white font-bold text-lg uppercase shadow-lg shadow-blue-200 dark:shadow-none">
                  {selectedUser.fullName.charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-neutral-900 dark:text-white">{selectedUser.fullName}</h3>
                  <p className="text-xs text-blue-600 dark:text-blue-400 font-bold uppercase tracking-widest">{selectedUser.rollNo} • {format(parseISO(selectedDate), 'PPPP')}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="text-neutral-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
              >
                Change Student
              </button>
            </div>

            <div className="flex justify-between items-center bg-neutral-900 dark:bg-black p-4 rounded-2xl shadow-xl shadow-neutral-200/50 dark:shadow-none">
              <h4 className="text-sm font-bold text-white uppercase tracking-widest flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                Existing Records
              </h4>
              {!showAddForm && (
                <button
                  onClick={() => setShowAddForm(true)}
                  className="flex items-center gap-2 px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20"
                >
                  <PlusCircle className="w-4 h-4" /> Add Record
                </button>
              )}
            </div>

            {showAddForm && (
              <div className="p-6 bg-white dark:bg-neutral-800 border-2 border-blue-100 dark:border-blue-900/30 rounded-2xl animate-in zoom-in-95 duration-200">
                <h5 className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-widest mb-4">Add Manual Record</h5>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1.5 ml-1">Time</label>
                    <input
                      type="time"
                      defaultValue={format(new Date(), 'HH:mm')}
                      onChange={(e) => {
                        const [hours, minutes] = e.target.value.split(':');
                        const date = new Date(selectedDate);
                        date.setHours(parseInt(hours), parseInt(minutes));
                        setNewRecord({ ...newRecord, timestamp: date.toISOString() });
                      }}
                      className="w-full px-4 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm [color-scheme:dark]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-1.5 ml-1">Status</label>
                    <select
                      value={newRecord.status}
                      onChange={(e) => setNewRecord({ ...newRecord, status: e.target.value as any })}
                      className="w-full px-4 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm transition-all"
                    >
                      <option value="present">Present</option>
                      <option value="late">Late</option>
                      <option value="early_leave">Early Leave</option>
                      <option value="proxy_attempt">Proxy (Violation)</option>
                    </select>
                  </div>
                  <div className="flex items-end gap-2">
                    <button
                      onClick={() => handleSaveRecord(newRecord)}
                      className="flex-1 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
                    >
                      <Save className="w-4 h-4" /> Save
                    </button>
                    <button
                      onClick={() => setShowAddForm(false)}
                      className="px-4 py-2 bg-neutral-100 dark:bg-neutral-700 text-neutral-500 dark:text-neutral-400 rounded-lg font-bold text-sm hover:bg-neutral-200 dark:hover:bg-neutral-600"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {loading ? (
                <div className="text-center py-8">
                  <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent animate-spin rounded-full mx-auto mb-2" />
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 uppercase tracking-widest font-bold">Synchronizing...</p>
                </div>
              ) : records.length === 0 ? (
                <div className="text-center py-8 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200 dark:border-neutral-700">
                  <p className="text-sm font-medium text-neutral-400 dark:text-neutral-500">No records found for this date.</p>
                </div>
              ) : (
                records.map(record => (
                  <EditableRecordRow key={record.id} record={record} onSave={handleSaveRecord} />
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const EditableRecordRow: React.FC<{ record: AttendanceRecord, onSave: (r: AttendanceRecord | Partial<AttendanceRecord>) => void }> = ({ record, onSave }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<AttendanceRecord>(record);

  if (isEditing) {
    return (
      <div className="p-4 bg-white dark:bg-neutral-800 border-2 border-blue-600 rounded-2xl shadow-lg ring-4 ring-blue-50 dark:ring-blue-900/20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            type="time"
            defaultValue={format(parseISO(record.timestamp), 'HH:mm')}
            onChange={(e) => {
              const [hours, minutes] = e.target.value.split(':');
              const date = new Date(record.date);
              date.setHours(parseInt(hours), parseInt(minutes));
              setEditData({ ...editData, timestamp: date.toISOString() });
            }}
            className="px-4 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm [color-scheme:dark]"
          />
          <select
            value={editData.status}
            onChange={(e) => setEditData({ ...editData, status: e.target.value as any })}
            className="px-4 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm"
          >
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="early_leave">Early Leave</option>
            <option value="proxy_attempt">Proxy (Violation)</option>
          </select>
          <div className="flex gap-2">
            <button
              onClick={() => {
                onSave(editData);
                setIsEditing(false);
              }}
              className="flex-1 bg-blue-600 text-white rounded-lg font-bold text-sm"
            >
              Update
            </button>
            <button
              onClick={() => setIsEditing(false)}
              className="px-4 bg-neutral-100 dark:bg-neutral-700 text-neutral-500 dark:text-neutral-400 rounded-lg font-bold text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-center justify-between p-4 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-2xl hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg transition-all">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
          <span className="text-sm font-bold text-neutral-700 dark:text-neutral-300">{format(parseISO(record.timestamp), 'hh:mm a')}</span>
        </div>
        <div className="h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
        <span className={cn(
          "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
          record.status === 'present' ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400" :
          record.status === 'late' ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400" :
          record.status === 'early_leave' ? "bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-400" :
          "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
        )}>
          {record.status.replace('_', ' ')}
        </span>
      </div>
      <button
        onClick={() => setIsEditing(true)}
        className="opacity-0 group-hover:opacity-100 p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all"
      >
        <Save className="w-4 h-4" />
      </button>
    </div>
  );
};
