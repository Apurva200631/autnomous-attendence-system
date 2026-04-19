import React, { useRef, useState, useEffect } from 'react';
import Webcam from 'react-webcam';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { db, sendNotification } from '../firebase';
import { UserProfile } from '../types';
import { Camera, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'react-hot-toast';

interface FaceEnrollmentProps {
  userProfile: UserProfile | null;
}

export default function FaceEnrollment({ userProfile }: FaceEnrollmentProps) {
  const webcamRef = useRef<Webcam>(null);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [enrolled, setEnrolled] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (userProfile?.faceDescriptor) {
      setEnrolled(true);
    }
  }, [userProfile]);

  const handleEnroll = async () => {
    if (!userProfile) return;
    setIsEnrolling(true);
    
    // Simulate face descriptor generation
    // In a real app, we would use face-api.js to extract the descriptor from the webcam image
    setTimeout(async () => {
      try {
        const mockDescriptor = Array.from({ length: 128 }, () => Math.random());
        await updateDoc(doc(db, 'users', userProfile.uid), {
          faceDescriptor: mockDescriptor
        });
        
        sendNotification({
          userId: userProfile.uid,
          title: 'Face Enrollment Complete',
          message: 'Your face data has been successfully enrolled. You can now mark attendance using the autonomous system.',
          type: 'success'
        }, userProfile.email);

        setEnrolled(true);
        toast.success('Face enrolled successfully!');
      } catch (error) {
        toast.error('Enrollment failed. Please try again.');
      } finally {
        setIsEnrolling(false);
      }
    }, 2000);
  };

  if (enrolled) {
    return (
      <div className="max-w-md mx-auto mt-12 text-center p-8 bg-white rounded-2xl shadow-xl border border-neutral-200">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-50 rounded-full mb-4">
          <CheckCircle className="w-8 h-8 text-green-600" />
        </div>
        <h2 className="text-2xl font-bold text-neutral-900">Face Enrolled!</h2>
        <p className="text-neutral-500 mt-2">Your face data is securely stored for autonomous attendance.</p>
        <button
          onClick={() => navigate('/')}
          className="mt-6 w-full py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-all"
        >
          Go to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto mt-8">
      <div className="bg-white p-8 rounded-2xl shadow-xl border border-neutral-200">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-neutral-900">Face Enrollment</h2>
          <p className="text-neutral-500 mt-1">Please look directly into the camera to capture your face data.</p>
        </div>

        <div className="relative aspect-video bg-neutral-900 rounded-xl overflow-hidden mb-6 border-4 border-neutral-100 shadow-inner">
          <Webcam
            audio={false}
            ref={webcamRef}
            screenshotFormat="image/jpeg"
            className="w-full h-full object-cover"
            mirrored={true}
            imageSmoothing={true}
            disablePictureInPicture={true}
            forceScreenshotSourceSize={true}
            onUserMedia={() => {}}
            onUserMediaError={() => {}}
            screenshotQuality={1}
          />
          {isEnrolling && (
            <div className="absolute inset-0 bg-blue-600/20 backdrop-blur-[2px] flex flex-col items-center justify-center text-white">
              <RefreshCw className="w-12 h-12 animate-spin mb-4" />
              <p className="font-bold text-lg uppercase tracking-widest">Analyzing Face...</p>
            </div>
          )}
          <div className="absolute inset-0 pointer-events-none border-[40px] border-black/40">
            <div className="w-full h-full border-2 border-blue-400/50 rounded-[10%] relative">
              <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-blue-500"></div>
              <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-blue-500"></div>
              <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-blue-500"></div>
              <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-blue-500"></div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <div className="flex items-start gap-3 p-4 bg-blue-50 rounded-xl border border-blue-100">
            <Camera className="w-5 h-5 text-blue-600 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-blue-900">Good Lighting</p>
              <p className="text-xs text-blue-700">Ensure your face is well-lit and clearly visible.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 bg-amber-50 rounded-xl border border-amber-100">
            <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-900">No Obstructions</p>
              <p className="text-xs text-amber-700">Remove masks, sunglasses, or hats for better accuracy.</p>
            </div>
          </div>
        </div>

        <button
          onClick={handleEnroll}
          disabled={isEnrolling}
          className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50 shadow-lg shadow-blue-200 flex items-center justify-center gap-2"
        >
          {isEnrolling ? 'Processing...' : 'Capture & Enroll Face'}
        </button>
      </div>
    </div>
  );
}
