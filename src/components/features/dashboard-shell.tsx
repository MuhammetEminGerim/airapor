'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  HardHat,
  LayoutDashboard,
  FileText,
  PieChart,
  Settings,
  LogOut,
  Search,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ArrowRight,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

const navItems = [
  { label: 'Genel Bakış', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Saha Denetimi', href: '/dashboard/isg-denetim', icon: HardHat },
  { label: 'Rapor Arşivi', href: '/dashboard/reports', icon: FileText },
  { label: 'İstatistikler', href: '/dashboard/stats', icon: PieChart },
  { label: 'Firma & Ayarlar', href: '/dashboard/settings', icon: Settings },
]

interface QuickReportHit {
  id: string
  title: string
  type: string
  report_number?: string | null
  created_at: string
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [isNavExpanded, setIsNavExpanded] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [recentReports, setRecentReports] = useState<QuickReportHit[]>([])
  const [isSearchLoading, setIsSearchLoading] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setIsSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!isSearchOpen) return
    let active = true
    const loadQuickReports = async () => {
      setIsSearchLoading(true)
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user || !active) return
        const { data } = await supabase
          .from('reports')
          .select('id, title, type, report_number, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(30)
        if (active && Array.isArray(data)) {
          setRecentReports(data as QuickReportHit[])
        }
      } catch {
        // Arama diyaloğu sayfa kısayolları ile çalışmaya devam eder
      } finally {
        if (active) setIsSearchLoading(false)
      }
    }
    void loadQuickReports()
    return () => {
      active = false
    }
  }, [isSearchOpen])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredNavItems = useMemo(() => {
    if (!normalizedQuery) return navItems
    return navItems.filter((item) => item.label.toLowerCase().includes(normalizedQuery))
  }, [normalizedQuery])

  const filteredReports = useMemo(() => {
    if (!normalizedQuery) return recentReports.slice(0, 6)
    return recentReports
      .filter(
        (report) =>
          report.title.toLowerCase().includes(normalizedQuery) ||
          (report.report_number || '').toLowerCase().includes(normalizedQuery) ||
          report.type.toLowerCase().includes(normalizedQuery)
      )
      .slice(0, 8)
  }, [recentReports, normalizedQuery])

  const navigateFromSearch = (href: string) => {
    setIsSearchOpen(false)
    setSearchQuery('')
    router.push(href)
  }

  const handleLogout = async () => {
    try {
      sessionStorage.removeItem('isg_cache_recent_reports')
      sessionStorage.removeItem('isg_cache_open_dof')
      sessionStorage.removeItem('isg_cache_user_name')
    } catch {
      // sessionStorage erişimi kapalıysa yoksay
    }
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const currentLabel =
    navItems.find((i) => pathname === i.href || (i.href !== '/dashboard' && pathname.startsWith(`${i.href}/`)))
      ?.label || 'Çalışma Alanı'

  return (
    <div className="dashboard-shell flex-1 flex w-full min-h-screen relative">
      <aside
        aria-label="İSG Saha navigasyonu"
        className={`fixed left-4 top-1/2 z-40 flex -translate-y-1/2 flex-col gap-2 overflow-hidden rounded-2xl border border-border/80 bg-card/85 p-2 shadow-2xl shadow-black/20 backdrop-blur-2xl transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${isNavExpanded ? 'w-[224px]' : 'w-[56px]'}`}
      >
        <button
          type="button"
          aria-label={isNavExpanded ? 'Menüyü daralt' : 'Menüyü genişlet'}
          aria-expanded={isNavExpanded}
          onClick={() => setIsNavExpanded((expanded) => !expanded)}
          className={`flex h-9 shrink-0 items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${isNavExpanded ? 'w-full justify-between px-3' : 'w-full justify-center'}`}
        >
          {isNavExpanded && <span className="text-[10px] font-bold uppercase tracking-[.12em]">Menü</span>}
          {isNavExpanded ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        <Link
          href="/dashboard"
          className={`flex h-10 shrink-0 items-center gap-3 overflow-hidden rounded-xl text-foreground transition-colors hover:bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${isNavExpanded ? 'w-full px-3' : 'w-full justify-center'}`}
        >
          <div className="w-5 h-5 flex items-center justify-center shrink-0">
            <HardHat className="h-5 w-5" />
          </div>
          <span className={`whitespace-nowrap text-sm font-bold tracking-tight transition-opacity duration-200 ${isNavExpanded ? 'opacity-100' : 'w-0 opacity-0'}`}>
            İSG SAHA
          </span>
        </Link>

        {/* Navigation Links */}
        <nav id="dashboard-primary-navigation" aria-label="Ana gezinme" className="flex flex-col gap-2">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`))
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`flex h-10 w-full shrink-0 items-center gap-3 overflow-hidden rounded-xl transition-colors hover:bg-muted/70 focus-visible:bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${isNavExpanded ? 'px-3' : 'justify-center'} ${
                  isActive
                    ? 'text-foreground font-bold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <div className="flex h-5 w-5 shrink-0 items-center justify-center">
                  <item.icon className="h-4 w-4" />
                </div>
                <span className={`whitespace-nowrap text-xs font-semibold transition-opacity duration-200 ${isNavExpanded ? 'opacity-100' : 'w-0 opacity-0'}`}>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="mx-1 my-1 h-px shrink-0 bg-border/60" />

        {/* Logout */}
        <button
          onClick={handleLogout}
          className={`flex h-10 w-full shrink-0 cursor-pointer items-center gap-3 overflow-hidden rounded-xl text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${isNavExpanded ? 'px-3' : 'justify-center'}`}
        >
          <div className="w-5 h-5 flex items-center justify-center shrink-0">
            <LogOut className="h-4 w-4" />
          </div>
          <span className={`whitespace-nowrap text-xs font-semibold transition-opacity duration-200 ${isNavExpanded ? 'opacity-100' : 'w-0 opacity-0'}`}>
            Çıkış Yap
          </span>
        </button>
      </aside>

      {/* Main Content Area */}
      <div className={`dashboard-main-column min-w-0 flex-1 flex flex-col w-full pr-4 sm:pr-8 py-4 sm:py-6 transition-[padding] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${isNavExpanded ? 'pl-[244px] sm:pl-[256px]' : 'pl-20 sm:pl-24'}`}>
        <header className="dashboard-topbar h-12 flex items-center justify-between gap-4 border-b border-border/60 pb-3 mb-6">
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-semibold">
            <span>İSG SAHA</span>
            <span>/</span>
            <span className="text-foreground font-bold">{currentLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="flex items-center gap-2 bg-muted/60 hover:bg-muted border border-border/80 px-3 py-1.5 rounded-full text-xs text-muted-foreground hover:text-foreground w-48 sm:w-64 shadow-inner transition-colors cursor-pointer text-left"
          >
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="truncate">Hızlı arama...</span>
            <kbd className="ml-auto text-[10px] font-mono bg-background border border-border px-1.5 py-0.5 rounded text-foreground font-semibold">
              ⌘K
            </kbd>
          </button>
        </header>

        <main className="dashboard-content flex-1 w-full max-w-none">{children}</main>
      </div>

      <Dialog
        open={isSearchOpen}
        onOpenChange={(open) => {
          setIsSearchOpen(open)
          if (!open) setSearchQuery('')
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Hızlı Arama ve Gezinme</DialogTitle>
            <DialogDescription>
              Raporlarınızda başlık veya rapor numarası ile arayın ya da sayfalara hızlı geçin.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rapor adı, rapor no veya sayfa yazın..."
                className="pl-9"
              />
            </div>

            {filteredNavItems.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                  Sayfalar
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {filteredNavItems.map((item) => (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => navigateFromSearch(item.href)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 hover:bg-muted px-3 py-2 text-xs font-medium text-left transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <item.icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Son Raporlar
                </p>
                {isSearchLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : null}
              </div>

              {filteredReports.length === 0 ? (
                <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                  {isSearchLoading
                    ? 'Raporlar yükleniyor...'
                    : normalizedQuery
                      ? 'Aramanızla eşleşen rapor bulunamadı.'
                      : 'Henüz kayıtlı raporunuz bulunmuyor.'}
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-1">
                  {filteredReports.map((report) => (
                    <button
                      key={report.id}
                      type="button"
                      onClick={() => navigateFromSearch(`/dashboard/reports/${report.id}`)}
                      className="w-full flex items-center justify-between gap-3 rounded-lg border border-transparent hover:border-border hover:bg-muted/60 px-3 py-2 text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{report.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {report.report_number ? `${report.report_number} · ` : ''}
                          {new Date(report.created_at).toLocaleDateString('tr-TR')}
                        </p>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <nav className="dashboard-mobile-nav" aria-label="Ana gezinme">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            data-active={pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`))}
            aria-current={pathname === item.href ? 'page' : undefined}
          >
            <item.icon aria-hidden="true" />
            <span>{item.label === 'Firma & Ayarlar' ? 'Ayarlar' : item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
