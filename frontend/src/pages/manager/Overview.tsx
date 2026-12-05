import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { ActivityList } from '@/components/common/ActivityList'
import { Heading } from '@/components/common/Heading'
import { KpiCards } from '@/components/dashboard/KpiCards'
import { PerformanceChart } from '@/components/dashboard/PerformanceChart'
import { RecoveryPipeline } from '@/components/dashboard/RecoveryPipeline'
import { RiskChart } from '@/components/dashboard/RiskChart'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'
import { api } from '@/services/api'
import type {
  DashboardOverviewData,
  RecentActivityData,
  RecoveryPerformanceData,
  RecoveryPipelineData,
  RiskDistributionData,
} from '@/types/api'
import { formatRelativeTimestamp } from '@/utils/format'
import { button, muted, panel } from '@/utils/styles'

function toApiRange(rangeLabel: string): string {
  if (rangeLabel === 'Last 7 Days') return '7d'
  if (rangeLabel === 'Last 90 Days') return '90d'
  return '30d'
}

export function Overview() {
  const navigate = useNavigate()
  const { range, setRange } = useRecoveryDemo()
  const apiRange = toApiRange(range)

  const [overviewData, setOverviewData] = useState<DashboardOverviewData | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState<string | null>(null)

  const [perfData, setPerfData] = useState<RecoveryPerformanceData | null>(null)
  const [perfLoading, setPerfLoading] = useState(true)
  const [perfError, setPerfError] = useState<string | null>(null)

  const [riskData, setRiskData] = useState<RiskDistributionData | null>(null)
  const [riskLoading, setRiskLoading] = useState(true)
  const [riskError, setRiskError] = useState<string | null>(null)

  const [pipelineData, setPipelineData] = useState<RecoveryPipelineData | null>(null)
  const [pipelineLoading, setPipelineLoading] = useState(true)
  const [pipelineError, setPipelineError] = useState<string | null>(null)

  const [activityData, setActivityData] = useState<RecentActivityData | null>(null)
  const [activityLoading, setActivityLoading] = useState(true)
  const [activityError, setActivityError] = useState<string | null>(null)

  const overviewReqIdRef = useRef(0)
  const perfReqIdRef = useRef(0)

  const loadOverview = useCallback(async (selectedRange: string) => {
    const reqId = ++overviewReqIdRef.current
    setOverviewLoading(true)
    setOverviewError(null)
    try {
      const res = await api.dashboard.overview(selectedRange)
      if (reqId === overviewReqIdRef.current) {
        setOverviewData(res.data)
      }
    } catch (err) {
      if (reqId === overviewReqIdRef.current) {
        setOverviewData(null)
        setOverviewError(err instanceof Error ? err.message : 'Failed to load dashboard overview')
      }
    } finally {
      if (reqId === overviewReqIdRef.current) {
        setOverviewLoading(false)
      }
    }
  }, [])

  const loadPerformance = useCallback(async (selectedRange: string) => {
    const reqId = ++perfReqIdRef.current
    setPerfLoading(true)
    setPerfError(null)
    try {
      const res = await api.dashboard.performance(selectedRange)
      if (reqId === perfReqIdRef.current) {
        setPerfData(res.data)
      }
    } catch (err) {
      if (reqId === perfReqIdRef.current) {
        setPerfData(null)
        setPerfError(err instanceof Error ? err.message : 'Failed to load recovery performance')
      }
    } finally {
      if (reqId === perfReqIdRef.current) {
        setPerfLoading(false)
      }
    }
  }, [])

  const loadRisk = useCallback(async () => {
    setRiskLoading(true)
    setRiskError(null)
    try {
      const res = await api.dashboard.riskDistribution()
      setRiskData(res.data)
    } catch (err) {
      setRiskData(null)
      setRiskError(err instanceof Error ? err.message : 'Failed to load risk distribution')
    } finally {
      setRiskLoading(false)
    }
  }, [])

  const loadPipeline = useCallback(async () => {
    setPipelineLoading(true)
    setPipelineError(null)
    try {
      const res = await api.dashboard.pipeline()
      setPipelineData(res.data)
    } catch (err) {
      setPipelineData(null)
      setPipelineError(err instanceof Error ? err.message : 'Failed to load recovery pipeline')
    } finally {
      setPipelineLoading(false)
    }
  }, [])

  const loadActivity = useCallback(async () => {
    setActivityLoading(true)
    setActivityError(null)
    try {
      const res = await api.dashboard.recentActivity(10)
      setActivityData(res.data)
    } catch (err) {
      setActivityData(null)
      setActivityError(err instanceof Error ? err.message : 'Failed to load recent activity')
    } finally {
      setActivityLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.all([loadOverview(apiRange), loadPerformance(apiRange)])
    return () => {
      overviewReqIdRef.current += 1
      perfReqIdRef.current += 1
    }
  }, [apiRange, loadOverview, loadPerformance])

  useEffect(() => {
    void Promise.all([loadRisk(), loadPipeline(), loadActivity()])
  }, [loadActivity, loadPipeline, loadRisk])

  const mappedEvents: string[][] = (activityData?.events || []).map((event) => [
    event.title,
    `${event.detail ? `${event.detail} · ` : ''}${formatRelativeTimestamp(event.timestamp)}`,
  ])

  return (
    <>
      <KpiCards
        live
        data={overviewData}
        rangeLabel={range}
        loading={overviewLoading}
        error={overviewError}
        onRetry={() => void loadOverview(apiRange)}
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <PerformanceChart
          live
          range={range}
          setRange={setRange}
          data={perfData}
          loading={perfLoading}
          error={perfError}
          onRetry={() => void loadPerformance(apiRange)}
        />
        <RiskChart
          live
          data={riskData}
          loading={riskLoading}
          error={riskError}
          onRetry={() => void loadRisk()}
        />
      </div>
      <RecoveryPipeline
        live
        data={pipelineData}
        loading={pipelineLoading}
        error={pipelineError}
        onRetry={() => void loadPipeline()}
      />
      <section className={`${panel} p-5`}>
        <Heading
          title="Recent Recovery Cases"
          description="Live case table integration is scheduled for the Recovery Cases phase."
        >
          <button className={button} onClick={() => navigate('/manager/cases')}>
            View all cases <ArrowRight size={15} />
          </button>
        </Heading>
        <p className={`mt-4 ${muted}`}>
          Live case rows are not loaded on Overview yet so sample demo figures are not shown as
          real organization records.
        </p>
      </section>
      <ActivityList
        live
        events={mappedEvents}
        loading={activityLoading}
        error={activityError}
        onRetry={() => void loadActivity()}
      />
    </>
  )
}
