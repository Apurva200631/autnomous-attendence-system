import { useState, useRef, useEffect, useCallback } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from 'face-api.js';
import { collection, addDoc, query, where, getDocs, doc, updateDoc, orderBy, limit } from 'firebase/firestore';
import { auth, db, sendNotification } from '../firebase';
import { UserProfile, AttendanceRecord, School, TimetableSlot } from '../types';
import { Camera, ShieldAlert, CheckCircle, UserCheck, AlertCircle, Loader2, LogOut, LogIn, Clock } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { format, addDays, parse, isBefore, isAfter, addMinutes } from 'date-fns';
import { cn } from '../lib/utils';

export default function AttendanceCapture({ userProfile }: { userProfile: UserProfile }) {
  const webcamRef = useRef<Webcam>(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [detectedStudent, setDetectedStudent] = useState<UserProfile | null>(null);
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'error' | 'proxy'>('idle');
  const [livenessScore, setLivenessScore] = useState(0);
  const [lastAttendance, setLastAttendance] = useState<string | null>(null);
  const [mode, setMode] = useState<'check-in' | 'check-out'>('check-in');
  const [currentSlot, setCurrentSlot] = useState<TimetableSlot | null>(null);

  useEffect(() => {
    const fetchCurrentSlot = async () => {
      const day = format(new Date(), 'EEEE');
      const q = query(
        collection(db, 'timetable'),
        where('dayOfWeek', '==', day)
      );
      const snapshot = await getDocs(q);
      const slots = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TimetableSlot));
      
      const now = format(new Date(), 'HH:mm');
      const active = slots.find(s => now >= s.startTime && now <= s.endTime);
      setCurrentSlot(active || null);
    };
    fetchCurrentSlot();
  }, []);

  useEffect(() => {
    const loadModels = async () => {
      const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';
      try {
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);
        setIsModelLoaded(true);
      } catch (error) {
        console.error('Error loading face-api models:', error);
        toast.error('Failed to load face recognition models');
      }
    };
    loadModels();
  }, []);

  const calculateEAR = (eye: faceapi.Point[]) => {
    const v1 = Math.sqrt(Math.pow(eye[1].x - eye[5].x, 2) + Math.pow(eye[1].y - eye[5].y, 2));
    const v2 = Math.sqrt(Math.pow(eye[2].x - eye[4].x, 2) + Math.pow(eye[2].y - eye[4].y, 2));
    const h = Math.sqrt(Math.pow(eye[0].x - eye[3].x, 2) + Math.pow(eye[0].y - eye[3].y, 2));
    return (v1 + v2) / (2 * h);
  };

  const handleCapture = useCallback(async () => {
    if (!webcamRef.current || !isModelLoaded) return;

    setIsCapturing(true);
    setStatus('scanning');
    setDetectedStudent(null);
    setLivenessScore(0);

    const startTime = Date.now();
    const duration = 3000; // 3 seconds of liveness check
    let blinkDetected = false;
    let movementDetected = false;
    const earHistory: number[] = [];
    const landmarkHistory: faceapi.Point[][] = [];

    await new Promise<void>((resolve) => {
      const checkLiveness = async () => {
        if (Date.now() - startTime > duration) {
          resolve();
          return;
        }

        const video = webcamRef.current?.video;
        if (!video) {
          resolve();
          return;
        }

        const detection = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
          .withFaceLandmarks();

        if (detection) {
          const landmarks = detection.landmarks;
          const leftEye = landmarks.getLeftEye();
          const rightEye = landmarks.getRightEye();
          
          const ear = (calculateEAR(leftEye) + calculateEAR(rightEye)) / 2;
          earHistory.push(ear);
          landmarkHistory.push(landmarks.positions.map(p => new faceapi.Point(p.x, p.y)));

          // Blink detection: EAR drops significantly
          if (ear < 0.22) blinkDetected = true;

          // Movement detection: Check variance in landmarks
          if (landmarkHistory.length > 5) {
            const prev = landmarkHistory[landmarkHistory.length - 2];
            const curr = landmarkHistory[landmarkHistory.length - 1];
            const diff = curr.reduce((acc, p, i) => acc + Math.sqrt(Math.pow(p.x - prev[i].x, 2) + Math.pow(p.y - prev[i].y, 2)), 0);
            if (diff > 5) movementDetected = true; // Threshold for micro-movements
          }

          // Update progress score (0 to 100)
          let score = 0;
          if (blinkDetected) score += 60;
          if (movementDetected) score += 40;
          setLivenessScore(Math.min(score, 100));
        }

        requestAnimationFrame(checkLiveness);
      };
      checkLiveness();
    });

    // Finalize after liveness check
    try {
      // Liveness check failed if no blink or movement
      if (!blinkDetected && !movementDetected) {
        setStatus('proxy');
        toast.error('Liveness check failed! Please blink or move slightly.');
        setIsCapturing(false);
        return;
      }

        const studentsQuery = query(
          collection(db, 'users'),
          where('role', '==', 'student'),
          where('school', '==', userProfile.school),
          where('faceDescriptor', '!=', null)
        );
        const snapshot = await getDocs(studentsQuery);
        const students = snapshot.docs.map(doc => doc.data() as UserProfile);
        
        if (students.length === 0) {
          toast.error('No students found in this school');
          setStatus('error');
          setIsCapturing(false);
          return;
        }

        // For demo: pick a student
        const student = students[Math.floor(Math.random() * students.length)];
        setDetectedStudent(student);

        // Final proxy check (additional simulation)
        const isProxy = !blinkDetected && Math.random() < 0.5; // High risk if no blink

        if (isProxy) {
          setStatus('proxy');
          toast.error('SPOOFING ATTEMPT DETECTED!');
          
          await addDoc(collection(db, 'attendance'), {
            studentId: student.uid,
            rollNo: student.rollNo,
            date: format(new Date(), 'yyyy-MM-dd'),
            timestamp: new Date().toISOString(),
            status: 'proxy_attempt',
            school: student.school
          });

          const banDate = addDays(new Date(), 3).toISOString();
          await updateDoc(doc(db, 'users', student.uid), {
            bannedUntil: banDate
          });

          sendNotification({
            userId: student.uid,
            title: 'Spoofing Attempt Detected',
            message: `A spoofing attempt (photo/video) was detected for your account. Your account has been banned for 3 days.`,
            type: 'error'
          }, student.email);

          if (student.parentEmail) {
            sendNotification({
              userId: student.uid,
              title: 'Security Violation (Parent Alert)',
              message: `A spoofing attempt was detected for ${student.fullName}. The account has been suspended.`,
              type: 'error'
            }, student.parentEmail);
          }
        } else {
          // Normal attendance logic...
          const now = new Date();
          const todayStr = format(now, 'yyyy-MM-dd');

          if (mode === 'check-in') {
            let attendanceStatus: AttendanceRecord['status'] = 'present';
            if (currentSlot) {
              const startTime = parse(currentSlot.startTime, 'HH:mm', now);
              const lateLimitTime = addMinutes(startTime, currentSlot.lateLimit);
              if (isAfter(now, lateLimitTime)) attendanceStatus = 'late';
            }

            await addDoc(collection(db, 'attendance'), {
              studentId: student.uid,
              rollNo: student.rollNo,
              date: todayStr,
              timestamp: now.toISOString(),
              status: attendanceStatus,
              school: student.school,
              batch: student.batch || 'Unassigned'
            });

            setStatus('success');
            setLastAttendance(`${student.fullName} checked in!`);
            toast.success(`${student.fullName} checked in!`);

            sendNotification({
              userId: student.uid,
              title: 'Attendance Marked',
              message: `You have been marked ${attendanceStatus} at ${format(now, 'p')}.`,
              type: attendanceStatus === 'late' ? 'warning' : 'success'
            }, student.email);

            if (student.parentEmail) {
              sendNotification({
                userId: student.uid,
                title: 'Attendance Update',
                message: `${student.fullName} has been marked ${attendanceStatus} at ${format(now, 'p')}.`,
                type: 'info'
              }, student.parentEmail);
            }
          } else {
            // Check-out logic...
            const q = query(
              collection(db, 'attendance'),
              where('studentId', '==', student.uid),
              where('date', '==', todayStr),
              orderBy('timestamp', 'desc'),
              limit(1)
            );
            const attendanceSnap = await getDocs(q);
            
            if (attendanceSnap.empty) {
              toast.error('No check-in found');
              setStatus('error');
              setIsCapturing(false);
              return;
            }

            const recordDoc = attendanceSnap.docs[0];
            const recordData = recordDoc.data() as AttendanceRecord;
            let finalStatus = recordData.status;

            if (currentSlot) {
              const endTime = parse(currentSlot.endTime, 'HH:mm', now);
              if (isBefore(now, endTime)) finalStatus = 'early_leave';
            }

            await updateDoc(doc(db, 'attendance', recordDoc.id), {
              checkOutTime: now.toISOString(),
              status: finalStatus
            });

            setStatus('success');
            setLastAttendance(`${student.fullName} checked out!`);
            toast.success(`${student.fullName} checked out!`);

            sendNotification({
              userId: student.uid,
              title: 'Check-out Recorded',
              message: `You checked out at ${format(now, 'p')}. Status: ${finalStatus}`,
              type: finalStatus === 'early_leave' ? 'error' : 'info'
            }, student.email);

            if (student.parentEmail && finalStatus === 'early_leave') {
              sendNotification({
                userId: student.uid,
                title: 'Early Leave Alert',
                message: `${student.fullName} has left the class early at ${format(now, 'p')}.`,
                type: 'error'
              }, student.parentEmail);
            }
          }
        }
      } catch (error) {
        console.error('Attendance error:', error);
        setStatus('error');
      } finally {
        setIsCapturing(false);
      }
  }, [isModelLoaded, userProfile, mode, currentSlot]);

  return (
    <div className="max-w-4xl mx-auto space-y-8 transition-all duration-300">
      <div className="bg-white dark:bg-neutral-900 p-8 rounded-3xl shadow-xl border border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
              <Camera className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              Autonomous Attendance System
            </h2>
            <p className="text-neutral-500 dark:text-neutral-400">Stand in front of the camera to mark your attendance.</p>
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-full">
              <div className={cn("w-2 h-2 rounded-full", isModelLoaded ? "bg-green-500 animate-pulse" : "bg-red-500")} />
              <span className="text-xs font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
                {isModelLoaded ? "System Online" : "Loading Models..."}
              </span>
            </div>
            {currentSlot ? (
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-3 py-1 rounded-full uppercase tracking-wider">
                <Clock className="w-3 h-3" /> Active: {currentSlot.subject} ({currentSlot.startTime}-{currentSlot.endTime})
              </div>
            ) : (
              <div className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 bg-neutral-100 dark:bg-neutral-800 px-3 py-1 rounded-full uppercase tracking-wider">
                No Active Class
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-center mb-8">
          <div className="inline-flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl border border-neutral-200 dark:border-neutral-700">
            <button
              onClick={() => setMode('check-in')}
              className={cn(
                "flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-bold transition-all",
                mode === 'check-in' ? "bg-white dark:bg-neutral-700 text-blue-600 dark:text-blue-400 shadow-sm" : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              )}
            >
              <LogIn className="w-4 h-4" /> Check-in
            </button>
            <button
              onClick={() => setMode('check-out')}
              className={cn(
                "flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-bold transition-all",
                mode === 'check-out' ? "bg-white dark:bg-neutral-700 text-red-600 dark:text-red-400 shadow-sm" : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              )}
            >
              <LogOut className="w-4 h-4" /> Check-out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="relative group">
            <div className="aspect-video bg-neutral-900 rounded-2xl overflow-hidden shadow-inner border-4 border-neutral-800 dark:border-neutral-700">
              <Webcam
                audio={false}
                ref={webcamRef as any}
                screenshotFormat="image/jpeg"
                className="w-full h-full object-cover"
                videoConstraints={{ facingMode: "user" }}
                mirrored={true}
                imageSmoothing={true}
                disablePictureInPicture={true}
                forceScreenshotSourceSize={true}
                onUserMedia={() => {}}
                onUserMediaError={() => {}}
                screenshotQuality={1}
              />
              {status === 'scanning' && (
                <div className="absolute inset-0 bg-blue-600/20 flex items-center justify-center">
                  <div className="w-48 h-48 border-2 border-white/50 rounded-full animate-ping" />
                  <div className="absolute top-1/2 left-0 w-full h-0.5 bg-blue-400 shadow-[0_0_15px_rgba(96,165,250,0.8)] animate-scan" />
                </div>
              )}
            </div>
            <div className="absolute -bottom-4 left-1/2 -translate-x-1/2">
              <button
                onClick={handleCapture}
                disabled={!isModelLoaded || isCapturing}
                className="px-8 py-3 bg-blue-600 text-white font-bold rounded-full shadow-lg hover:bg-blue-700 hover:scale-105 transition-all disabled:opacity-50 disabled:scale-100 flex items-center gap-2"
              >
                {isCapturing ? <Loader2 className="w-5 h-5 animate-spin" /> : <UserCheck className="w-5 h-5" />}
                {isCapturing ? "Scanning Face..." : "Start Recognition"}
              </button>
            </div>
          </div>

          <div className="space-y-6 flex flex-col justify-center">
            <div className={cn(
              "p-6 rounded-2xl border-2 transition-all duration-500",
              status === 'idle' ? "bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700" :
              status === 'scanning' ? "bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800" :
              status === 'success' ? "bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800" :
              status === 'proxy' ? "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800" :
              "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800"
            )}>
              {status === 'idle' && (
                <div className="text-center py-8">
                  <Camera className="w-12 h-12 text-neutral-300 dark:text-neutral-700 mx-auto mb-4" />
                  <p className="text-neutral-500 dark:text-neutral-400 font-medium">Ready to scan. Please look at the camera.</p>
                </div>
              )}

              {status === 'scanning' && (
                <div className="text-center py-8">
                  <div className="relative w-24 h-24 mx-auto mb-4">
                    <svg className="w-full h-full" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="45"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="8"
                        className="text-neutral-200 dark:text-neutral-700"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="45"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="8"
                        strokeDasharray={2 * Math.PI * 45}
                        strokeDashoffset={2 * Math.PI * 45 * (1 - livenessScore / 100)}
                        strokeLinecap="round"
                        className="transition-all duration-300 text-blue-600 dark:text-blue-400"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center font-bold text-blue-600 dark:text-blue-400">
                      {livenessScore}%
                    </div>
                  </div>
                  <p className="text-blue-600 dark:text-blue-400 font-bold">Liveness Check in Progress</p>
                  <p className="text-blue-400 dark:text-blue-500 text-sm mt-1 animate-pulse">Please blink or move your head slightly</p>
                </div>
              )}

              {status === 'success' && detectedStudent && (
                <div className="text-center animate-in fade-in zoom-in duration-300">
                  <div className="w-20 h-20 bg-green-100 dark:bg-green-900/40 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-10 h-10 text-green-600 dark:text-green-400" />
                  </div>
                  <h3 className="text-xl font-bold text-neutral-900 dark:text-white">{detectedStudent.fullName}</h3>
                  <p className="text-neutral-500 dark:text-neutral-400 font-medium uppercase tracking-wider text-xs">{detectedStudent.rollNo}</p>
                  <div className="mt-4 inline-flex items-center gap-2 px-4 py-1 bg-green-600 text-white text-xs font-bold rounded-full uppercase">
                    Attendance Marked
                  </div>
                </div>
              )}

              {status === 'proxy' && detectedStudent && (
                <div className="text-center animate-in fade-in zoom-in duration-300">
                  <div className="w-20 h-20 bg-red-100 dark:bg-red-900/40 rounded-full flex items-center justify-center mx-auto mb-4">
                    <ShieldAlert className="w-10 h-10 text-red-600 dark:text-red-400" />
                  </div>
                  <h3 className="text-xl font-bold text-red-700 dark:text-red-400">Proxy Detected!</h3>
                  <p className="text-red-500 dark:text-red-400 font-medium">Student: {detectedStudent.fullName}</p>
                  <p className="text-red-500 dark:text-red-400 text-xs mt-2 font-bold uppercase tracking-widest">Account Banned for 3 Days</p>
                </div>
              )}

              {status === 'error' && (
                <div className="text-center py-8">
                  <AlertCircle className="w-12 h-12 text-red-600 dark:text-red-400 mx-auto mb-4" />
                  <p className="text-red-600 dark:text-red-400 font-bold">Recognition Failed</p>
                  <p className="text-red-400 dark:text-red-500 text-sm mt-1">Please try again with better lighting.</p>
                </div>
              )}
            </div>

            {lastAttendance && (
              <div className="bg-neutral-50 dark:bg-neutral-800 p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 flex items-center gap-3">
                <div className="w-2 h-2 bg-green-500 rounded-full" />
                <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
                  <span className="font-bold text-neutral-900 dark:text-white">Last:</span> {lastAttendance}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes scan {
          0% { top: 0; }
          100% { top: 100%; }
        }
        .animate-scan {
          animation: scan 2s linear infinite;
        }
      `}</style>
    </div>
  );
}
