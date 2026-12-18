import { createFileRoute, Link } from '@tanstack/react-router';
import { HistoryIcon, SlidersHorizontalIcon } from 'lucide-react';

import PostureStageCard from '@/components/posture/posture-stage-card';
import PostureTelemetryCard from '@/components/posture/posture-telemetry-card';
import { buttonVariants } from '@/components/ui/button';
import { useLocale } from '@/hooks/use-locale';
import { m } from '@/paraglide/messages';

const MonitorPage = () => {
  const { t } = useLocale();

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <PostureStageCard />
      </div>

      <div className="lg:col-span-5">
        <PostureTelemetryCard
          footerActions={
            <>
              <Link
                className={buttonVariants({ size: 'xs', variant: 'ghost' })}
                to="/activity"
              >
                <HistoryIcon data-icon="inline-start" />
                {t(m.telemetry_link_activity)}
              </Link>
              <Link
                className={buttonVariants({ size: 'xs', variant: 'ghost' })}
                to="/settings"
              >
                <SlidersHorizontalIcon data-icon="inline-start" />
                {t(m.telemetry_link_settings)}
              </Link>
            </>
          }
        />
      </div>
    </div>
  );
};

export const Route = createFileRoute('/')({
  component: MonitorPage,
});
