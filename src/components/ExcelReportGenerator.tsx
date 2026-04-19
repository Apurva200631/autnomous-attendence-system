import React, { useState } from 'react';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { AttendanceRecord, UserProfile } from '../types';
import { FileSpreadsheet, Download, Filter, Loader2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import { format, startOfDay, endOfDay } from 'date-fns';
import { toast } from 'react-hot-toast';

export default function ExcelReportGenerator() {
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedBatch, setSelectedBatch] = useState('All');

  const generateReport = async () => {
    setLoading(true);
    try {
      // Fetch all attendance for the day
      let q = query(
        collection(db, 'attendance'),
        where('date', '==', selectedDate)
      );

      if (selectedBatch !== 'All') {
        q = query(q, where('batch', '==', selectedBatch));
      }

      const snapshot = await getDocs(q);
      const records = snapshot.docs.map(doc => doc.data() as AttendanceRecord);

      if (records.length === 0) {
        toast.error('No records found for the selected criteria');
        return;
      }

      // Fetch user details for names
      const usersSnapshot = await getDocs(collection(db, 'users'));
      const usersMap = new Map();
      usersSnapshot.docs.forEach(doc => {
        const data = doc.data() as UserProfile;
        usersMap.set(data.uid, data);
      });

      // Group by batch if "All" is selected, otherwise just one sheet
      const wb = XLSX.utils.book_new();

      const batches = selectedBatch === 'All' 
        ? Array.from(new Set(records.map(r => r.batch || 'Unassigned')))
        : [selectedBatch];

      batches.forEach(batch => {
        const batchRecords = records.filter(r => (r.batch || 'Unassigned') === batch);
        
        const data = batchRecords.map(r => {
          const user = usersMap.get(r.studentId);
          return {
            'Roll No': r.rollNo,
            'Full Name': user?.fullName || 'Unknown',
            'Email': user?.email || 'N/A',
            'Batch': r.batch || 'N/A',
            'School': r.school,
            'Status': r.status.toUpperCase(),
            'Check-in Time': format(new Date(r.timestamp), 'p'),
            'Check-out Time': r.checkOutTime ? format(new Date(r.checkOutTime), 'p') : 'N/A',
            'Date': r.date
          };
        });

        const ws = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, batch.substring(0, 31)); // Sheet name limit 31 chars
      });

      XLSX.writeFile(wb, `Attendance_Report_${selectedDate}_${selectedBatch}.xlsx`);
      toast.success('Report generated successfully!');
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error('Failed to generate report');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-green-50 dark:bg-green-950/20 rounded-lg">
          <FileSpreadsheet className="w-6 h-6 text-green-600 dark:text-green-400" />
        </div>
        <div>
          <h3 className="font-bold text-neutral-900 dark:text-white">Excel Reports</h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Download daily attendance reports by batch.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Select Date</label>
          <input
            type="date"
            className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm [color-scheme:dark]"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase mb-1">Select Batch</label>
          <select
            className="w-full px-3 py-2 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-lg text-sm"
            value={selectedBatch}
            onChange={e => setSelectedBatch(e.target.value)}
          >
            <option value="All">All Batches</option>
            <option value="Batch A">Batch A</option>
            <option value="Batch B">Batch B</option>
            <option value="Batch C">Batch C</option>
          </select>
        </div>
      </div>

      <button
        onClick={generateReport}
        disabled={loading}
        className="w-full py-2.5 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Download className="w-4 h-4" />
        )}
        Generate Excel Report
      </button>
    </div>
  );
}
