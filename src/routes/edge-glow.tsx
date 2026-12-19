import { createFileRoute } from '@tanstack/react-router';
import { useEffect } from 'react';

import EdgeGlowCanvas from '@/components/posture/edge-glow-canvas';

const EdgeGlowPage = () => {
  useEffect(() => {
    const previousHtmlBg = document.documentElement.style.background;
    const previousBodyBg = document.body.style.background;
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    return () => {
      document.documentElement.style.background = previousHtmlBg;
      document.body.style.background = previousBodyBg;
    };
  }, []);

  return (
    <div className="min-h-screen w-screen bg-transparent">
      <EdgeGlowCanvas active tone="warning" />
    </div>
  );
};

export const Route = createFileRoute('/edge-glow')({
  component: EdgeGlowPage,
});
