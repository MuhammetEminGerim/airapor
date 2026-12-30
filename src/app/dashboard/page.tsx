'use client'

import { useEffect, useState } from 'react'
import {
  FileText,
  ArrowRight,
  HardHat,
  FolderOpen,
  AlertTriangle,
  CheckCircle2,
  Building2,
} from 'lucide-react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { createDevTimer } from '@/lib/dev-timing'
import type { ISGReportData } from '@/types/isg'

interface DashboardReport {
  id: string
  title: string
  type: string
  created_at: string
  status: string
  isg_data?: ISGReportData | null
}

const CACHE_KEY_REPORTS = 'isg_cache_recent_reports'
const CACHE_KEY_DOF = 'isg_cache_open_dof'
const CACHE_KEY_USER = 'isg_cache_user_name'

export default function DashboardPage() {
  // The first render must match on server and client; browser cache is restored after hydration.
  const [openDof, setOpenDof] = useState<number>(0)
  const [recentReports, setRecentReports] = useState<DashboardReport[]>([])
  const [userName, setUserName] = useState('Kullanıcı')
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    try {
      const cachedDof = sessionStorage.getItem(CACHE_KEY_DOF)
      const cachedReports = sessionStorage.getItem(CACHE_KEY_REPORTS)
      const cachedUser = sessionStorage.getItem(CACHE_KEY_USER)
      if (cachedDof !== null && Number.isFinite(Number(cachedDof))) setOpenDof(Number(cachedDof))
      if (cachedReports) {
        const parsedReports = JSON.parse(cachedReports)
        if (Array.isArray(parsedReports)) {
          setRecentReports(parsedReports)
          setIsLoading(false)
        }
      }
      if (cachedUser) setUserName(cachedUser)
    } catch {
      // Ignore invalid or unavailable browser cache and use the fresh server response.
    }

    const fetchData = async () => {
      const timer = createDevTimer('dashboard-home')
      try {
        const { data: { user } } = await supabase.auth.getUser()
        timer.mark('auth-ready', { hasUser: Boolean(user) })

        if (!user) {
          setIsLoading(false)
          timer.end({ reason: 'no-user' })
          return
        }

        // Paralel İstek (Promise.all): Profil ve Raporları aynı anda çekerek süreyi yarıya indiriyoruz
        const [profileRes, reportsRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, company_name, certificate_no')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('reports')
            .select('id, title, type, created_at, status, isg_data')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(10),
        ])

        if (profileRes.data?.full_name) {
          setUserName(profileRes.data.full_name)
          try {
            sessionStorage.setItem(CACHE_KEY_USER, profileRes.data.full_name)
          } catch {
            // Tarayıcı depolama kotası veya gizli mod kısıtı yoksayılır
          }
        }

        if (!profileRes.error) {
          const hasCompanyOrCert = Boolean(
            profileRes.data?.company_name?.trim() || profileRes.data?.certificate_no?.trim(),
          )
          setNeedsProfileSetup(!hasCompanyOrCert)
        }

        if (reportsRes.error) {
          toast.error('Raporlar yüklenirken bir hata oluştu.')
        } else {
          const loadedReports = (reportsRes.data || []) as DashboardReport[]
          const computedOpenDof = loadedReports.reduce(
            (total, report) =>
              total +
              (report.isg_data?.findings?.filter((finding) => finding.status === 'open').length ?? 0),
            0,
          )

          setOpenDof(computedOpenDof)
          setRecentReports(loadedReports)

          // Bir sonraki yenilemede 0 ms gecikmeyle anında açılması için önbelleğe al
          try {
            sessionStorage.setItem(CACHE_KEY_REPORTS, JSON.stringify(loadedReports.slice(0, 4)))
            sessionStorage.setItem(CACHE_KEY_DOF, String(computedOpenDof))
          } catch {
            // Büyük rapor/base64 görsel kotayı aşarsa hata bildirimini tetikleme
          }
        }

        timer.mark('reports-ready', { reports: reportsRes.data?.length ?? 0 })
      } catch {
        toast.error('Panel verileri alınamadı.')
        timer.mark('fetch-error')
      } finally {
        setIsLoading(false)
        timer.end()
      }
    }

    fetchData()
  }, [])

  const greetingName = userName.trim().split(/\s+/)[0] || 'Kullanıcı'

  const today = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'long', weekday: 'long', timeZone: 'Europe/Istanbul' }).format(new Date())
  const latestReport = recentReports[0]
  const latestOpenFindingReport = recentReports.find((report) => report.isg_data?.findings?.some((finding) => finding.status === 'open'))
  const latestOpenFinding = latestOpenFindingReport?.isg_data?.findings?.find((finding) => finding.status === 'open')
  const latestFindingCount = latestReport?.isg_data?.findings?.length ?? 0
  const latestOpenCount = latestReport?.isg_data?.findings?.filter((finding) => finding.status === 'open').length ?? 0
  const hasOpenDof = openDof > 0
  const isCappedReportWindow = recentReports.length >= 10
  const dofScopePrefix = isCappedReportWindow ? 'Son 10 raporda' : 'Aktif raporlarda'

  return (
    <div className="dashboard-home dashboard-home-redesign">
      <header className="dashboard-welcome">
        <div>
          <p className="dashboard-redesign-kicker">{today}</p>
          <h1>Merhaba, <span>{greetingName}</span></h1>
          <p>Bugün ne yapmak istiyorsun?</p>
        </div>
        <Link href="/dashboard/isg-denetim" className="dashboard-redesign-primary">
          <HardHat size={17} /> Yeni denetim <ArrowRight size={16} />
        </Link>
      </header>

      {needsProfileSetup ? (
        <section
          aria-label="Kurumsal profil kurulumu"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#d9d2c2] bg-[#fbf9f2] px-4 py-3.5 text-sm shadow-xs"
        >
          <div className="flex items-start sm:items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e5e9df] text-[#34493c]">
              <Building2 size={18} />
            </span>
            <div>
              <strong className="block font-semibold text-[#262921]">
                Kurumsal PDF başlığını tamamla
              </strong>
              <span className="text-xs text-[#64695e]">
                Firma/OSGB logonuzu ve İSG-KATİP belge numaranızı bir kez ekleyin; tüm yeni raporlara otomatik yansısın.
              </span>
            </div>
          </div>
          <Link
            href="/dashboard/settings"
            className="inline-flex items-center gap-1.5 self-start sm:self-center whitespace-nowrap rounded-lg bg-[#34493c] px-3.5 py-2 text-xs font-semibold text-[#f8f4e9] hover:bg-[#293a30] transition-colors"
          >
            Ayarlara git <ArrowRight size={14} />
          </Link>
        </section>
      ) : null}

      <section className="dashboard-focus-grid" aria-label="Öncelikli durum ve son rapor">
        <article className={`dashboard-focus-card ${hasOpenDof ? 'has-alert' : 'is-clear'}`}>
          <div className="dashboard-focus-icon">
            {hasOpenDof ? <AlertTriangle size={21} /> : <CheckCircle2 size={21} />}
          </div>
          <div className="dashboard-focus-content">
            <span className="dashboard-redesign-label">{hasOpenDof ? 'DİKKAT GEREKTİREN DURUM' : 'DURUM TEMİZ'}</span>
            <h2>
              {hasOpenDof
                ? `${dofScopePrefix} ${openDof} açık aksiyon`
                : `${dofScopePrefix} açık aksiyon yok`}
            </h2>
            <p>
              {hasOpenDof
                ? (latestOpenFinding?.description || 'Bekleyen düzeltici faaliyetleri ilgili rapor üzerinden gözden geçir.')
                : isCappedReportWindow
                  ? 'Son on raporda bekleyen bir düzeltici faaliyet görünmüyor; tüm arşiv için Rapor Arşivi sekmesine bakabilirsin.'
                  : 'Mevcut raporlarda bekleyen bir düzeltici faaliyet görünmüyor.'}
            </p>
            {hasOpenDof ? (
              <Link href={latestOpenFindingReport ? `/dashboard/reports/${latestOpenFindingReport.id}` : '/dashboard/reports'}>
                Açık aksiyonlu raporu incele <ArrowRight size={14} />
              </Link>
            ) : null}
          </div>
        </article>

        <article className="dashboard-latest-card">
          <span className="dashboard-redesign-label">SON RAPOR</span>
          {latestReport ? (
            <>
              <h2 title={latestReport.title}>{latestReport.title}</h2>
              <p>
                <FileText size={14} />
                {new Date(latestReport.created_at).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })} · {latestFindingCount} bulgu
              </p>
              <Link href={`/dashboard/reports/${latestReport.id}`}>
                {latestOpenCount ? `${latestOpenCount} açık aksiyonu incele` : 'Raporu görüntüle'}
                <ArrowRight size={14} />
              </Link>
            </>
          ) : (
            <>
              <h2>İlk raporunu hazırla</h2>
              <p><FolderOpen size={14} /> Oluşturduğun saha raporları burada görünecek.</p>
              <Link href="/dashboard/isg-denetim">Denetime başla <ArrowRight size={14} /></Link>
            </>
          )}
        </article>
      </section>

      <section className="dashboard-reports-panel" aria-label="Son raporlar">
        <div className="dashboard-panel-header">
          <div>
            <span className="dashboard-redesign-label">GEÇMİŞTEN DEVAM ET</span>
            <h2>Son 3 rapor</h2>
          </div>
          <Link href="/dashboard/reports">Tümünü gör <ArrowRight size={14} /></Link>
        </div>

        {isLoading && recentReports.length === 0 ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 animate-pulse">
                <div className="w-8 h-8 rounded-lg bg-muted shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 bg-muted rounded w-2/5" />
                  <div className="h-2.5 bg-muted/60 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : recentReports.length ? (
          <div className="dashboard-redesign-report-list">
            {recentReports.slice(0, 3).map((report) => {
              const reportOpenCount = report.isg_data?.findings?.filter((finding) => finding.status === 'open').length ?? 0
              return (
                <Link href={`/dashboard/reports/${report.id}`} className="dashboard-redesign-report" key={report.id}>
                  <span className="dashboard-redesign-report-icon"><FileText size={17} /></span>
                  <span>
                    <strong>{report.title}</strong>
                    <small>{report.type.toLocaleUpperCase('tr-TR')} · {new Date(report.created_at).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })}</small>
                  </span>
                  {reportOpenCount > 0 ? (
                    <b>{reportOpenCount} açık</b>
                  ) : (
                    <i><CheckCircle2 size={15} /> Aksiyon yok</i>
                  )}
                  <ArrowRight size={15} />
                </Link>
              )
            })}
          </div>
        ) : (
          <div className="dashboard-report-empty">
            <FolderOpen size={21} />
            <strong>Henüz rapor oluşturmadın.</strong>
            <span>Yeni denetim başlattığında raporların burada görünecek.</span>
          </div>
        )}
      </section>
    </div>
  )
}
