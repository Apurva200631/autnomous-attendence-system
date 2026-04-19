import React, { useState, useEffect } from 'react';
import { collection, addDoc, getDocs, query, where, deleteDoc, doc, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { TimetableSlot, School } from '../types';
import { Calendar, Clock, Plus, Trash2, BookOpen, Users } from 'lucide-react';
import { toast } from 'react-hot-toast';

export default function TimetableManager() {
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [newSlot, setNewSlot] = useState<Partial<TimetableSlot>>({
    dayOfWeek: 'Monday',
    lateLimit: 15
  });

  const days: TimetableSlot['dayOfWeek'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  useEffect(() => {
    fetchTimetable();
  }, []);

  const fetchTimetable = async () => {
    try {
      const q = query(collection(db, 'timetable'), orderBy('dayOfWeek'), orderBy('startTime'));
      const snapshot = await getDocs(q);
      const fetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TimetableSlot));
      setSlots(fetched);
    } catch (error) {
      console.error('Error fetching timetable:', error);
      toast.error('Failed to load timetable');
    } finally {
      setLoading(false);
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlot.batch || !newSlot.subject || !newSlot.startTime || !newSlot.endTime) {
      return toast.error('Please fill all fields');
    }

    try {
      await addDoc(collection(db, 'timetable'), newSlot);
      toast.success('Slot added to timetable');
      setShowAdd(false);
      fetchTimetable();
    } catch (error) {
      toast.error('Failed to add slot');
    }
  };

  const handleDeleteSlot = async (id: string) => {
    if (!confirm('Are you sure you want to delete this slot?')) return;
    try {
      await deleteDoc(doc(db, 'timetable', id));
      toast.success('Slot deleted');
      fetchTimetable();
    } catch (error) {
      toast.error('Failed to delete slot');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 dark:text-white">Timetable Management</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">Define class schedules and attendance limits.</p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all text-sm font-semibold"
        >
          <Plus className="w-4 h-4 mr-2" /> Add Slot
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAddSlot} className="bg-white dark:bg-neutral-900 p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Batch</label>
            <input
              type="text"
              placeholder="e.g. Batch A"
              className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm"
              value={newSlot.batch || ''}
              onChange={e => setNewSlot({ ...newSlot, batch: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Subject</label>
            <input
              type="text"
              placeholder="e.g. Mathematics"
              className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm"
              value={newSlot.subject || ''}
              onChange={e => setNewSlot({ ...newSlot, subject: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Day</label>
            <select
              className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm"
              value={newSlot.dayOfWeek}
              onChange={e => setNewSlot({ ...newSlot, dayOfWeek: e.target.value as any })}
            >
              {days.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Start Time</label>
            <input
              type="time"
              className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm [color-scheme:dark]"
              value={newSlot.startTime || ''}
              onChange={e => setNewSlot({ ...newSlot, startTime: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">End Time</label>
            <input
              type="time"
              className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm [color-scheme:dark]"
              value={newSlot.endTime || ''}
              onChange={e => setNewSlot({ ...newSlot, endTime: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Late Limit (Mins)</label>
            <input
              type="number"
              className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm"
              value={newSlot.lateLimit || 15}
              onChange={e => setNewSlot({ ...newSlot, lateLimit: parseInt(e.target.value) })}
            />
          </div>
          <div className="md:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white text-sm font-bold rounded-lg hover:bg-blue-700"
            >
              Save Slot
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {slots.map(slot => (
          <div key={slot.id} className="bg-white dark:bg-neutral-900 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-sm hover:shadow-md transition-all group">
            <div className="flex justify-between items-start mb-3">
              <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <BookOpen className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <button
                onClick={() => slot.id && handleDeleteSlot(slot.id)}
                className="p-1.5 text-neutral-400 dark:text-neutral-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <h4 className="font-bold text-neutral-900 dark:text-white">{slot.subject}</h4>
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center text-xs text-neutral-500 dark:text-neutral-400">
                <Users className="w-3.5 h-3.5 mr-1.5" /> {slot.batch}
              </div>
              <div className="flex items-center text-xs text-neutral-500 dark:text-neutral-400">
                <Calendar className="w-3.5 h-3.5 mr-1.5" /> {slot.dayOfWeek}
              </div>
              <div className="flex items-center text-xs text-neutral-500 dark:text-neutral-400">
                <Clock className="w-3.5 h-3.5 mr-1.5" /> {slot.startTime} - {slot.endTime}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-neutral-50 dark:border-neutral-800">
              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-2 py-0.5 rounded-full uppercase">
                Late Limit: {slot.lateLimit}m
              </span>
            </div>
          </div>
        ))}
      </div>

      {slots.length === 0 && !loading && (
        <div className="text-center py-12 bg-white dark:bg-neutral-900 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700">
          <Calendar className="w-12 h-12 text-neutral-200 dark:text-neutral-700 mx-auto mb-3" />
          <p className="text-neutral-500 dark:text-neutral-400">No timetable slots defined yet.</p>
        </div>
      )}
    </div>
  );
}
