import React from 'react';

interface LogoProps {
  className?: string;
}

export default function Logo({ className = "w-10 h-10" }: LogoProps) {
  return (
    <img 
      src="https://mitvpu.ac.in/wp-content/uploads/2023/06/MIT-VPU-Logo.png" 
      alt="MIT VPU Logo" 
      className={className}
      referrerPolicy="no-referrer"
      onError={(e) => {
        (e.target as HTMLImageElement).src = "https://picsum.photos/seed/mit/100/100";
      }}
    />
  );
}
