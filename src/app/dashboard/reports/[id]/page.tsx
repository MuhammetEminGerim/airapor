'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Edit3,
  FileText,
  HardHat,
  Loader2,
  MapPin,
  Save,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { supabase } from '@/lib/supabase'
import {
  generateISGReportPDF,
  generateTextReportPDF,
  sanitizePdfFilename,
} from '@/lib/isg-pdf'
import { InspectionPhotoAnnotation } from '@/components/features/inspection-photo-annotation'
import { ReportShareDialog } from '@/components/features/report-share-dialog'
import type { ISGReportData } from '@/types/isg'

type Report = {
  id: string
  title: string
  type: string
  created_at: string
  status: string
  content: string
  input_text?: string | null
  report_number?: string | null
  isg_data?: ISGReportData | null
  is_public?: boolean
  share_token?: string | null
  share_expires_at?: string | null
}

function formatDate(value?: string | null) {
  if (!value) return 'Belirtilmedi'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
}

function InlineMarkdown({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>
    return <span key={index}>{part}</span>
  })}</>
}

function FormattedReportText({ content }: { content: string }) {
  const blocks = useMemo(() => {
    const lines = content.split(/\r?\n/)
    const result: Array<{ kind: 'heading' | 'paragraph' | 'list' | 'rule'; level?: number; text?: string; items?: string[] }> = []
    let paragraph: string[] = []
    let list: string[] = []
    const flushParagraph = () => {
      if (paragraph.length) result.push({ kind: 'paragraph', text: paragraph.join(' ').trim() })
      paragraph = []
    }
    const flushList = () => {
      if (list.length) result.push({ kind: 'list', items: list })
      list = []
    }

    for (const line of lines) {
      const heading = line.match(/^(#{1,3})\s+(.+)$/)
      if (heading) {
        flushParagraph()
        flushList()
        result.push({ kind: 'heading', level: heading[1].length, text: heading[2] })
      } else if (/^\s*---+\s*$/.test(line)) {
        flushParagraph()
        flushList()
        result.push({ kind: 'rule' })
      } else if (/^\s*[*-]\s+/.test(line)) {
        flushParagraph()
        list.push(line.replace(/^\s*[*-]\s+/, ''))
      } else if (!line.trim()) {
        flushParagraph()
        flushList()
      } else {
        flushList()
        paragraph.push(line.trim())
      }
    }
    flushParagraph()
    flushList()
    return result
  }, [content])

  return (
    <div className="space-y-4 text-[14px] leading-7 text-stone-700">
      {blocks.map((block, index) => {
        if (block.kind === 'rule') return <hr key={index} className="border-stone-200" />
        if (block.kind === 'heading') {
          const className = block.level === 1 ? 'text-2xl font-semibold tracking-tight text-stone-900' : block.level === 2 ? 'text-lg font-semibold text-stone-900' : 'text-base font-semibold text-stone-900'
          return <div key={index} className={className}><InlineMarkdown text={block.text || ''} /></div>
        }
        if (block.kind === 'list') {
          return <ul key={index} className="space-y-2 pl-5 marker:text-emerald-700 list-disc">{block.items?.map((item, itemIndex) => <li key={itemIndex}><InlineMarkdown text={item} /></li>)}</ul>
        }
        return <p key={index}><InlineMarkdown text={block.text || ''} /></p>
      })}
    </div>
  )
}

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const reportId = params.id
  const [report, setReport] = useState<Report | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  const loadReport = useCallback(async () => {
    setIsLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.replace('/login')
        return
      }

      const { data, error } = await supabase
        .from('reports')
        .select('id, title, type, created_at, status, content, input_text, report_number, isg_data, is_public, share_token, share_expires_at')
        .eq('id', reportId)
        .eq('user_id', user.id)
        .single()

      if (error || !data) throw error || new Error('Rapor bulunamadı.')
      const loaded = data as Report
      setReport(loaded)
      setEditContent(loaded.content || '')
    } catch {
      toast.error('Rapor açılamadı. Rapor silinmiş veya erişim izniniz olmayabilir.')
      router.replace('/dashboard/reports')
    } finally {
      setIsLoading(false)
    }
  }, [reportId, router])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const stats = useMemo(() => {
    const findings = report?.isg_data?.findings ?? []
    return {
      total: findings.length,
      high: findings.filter((finding) => finding.riskLevel === 'high').length,
      open: findings.filter((finding) => finding.status === 'open').length,
    }
  }, [report])

  const handleSaveText = async () => {
    if (!report) return
    setIsSaving(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Oturum açmanız gerekiyor.')
      const { error } = await supabase.from('reports').update({ content: editContent }).eq('id', report.id).eq('user_id', user.id)
      if (error) throw error
      setReport({ ...report, content: editContent })
      setIsEditing(false)
      toast.success('Rapor güncellendi.')
    } catch {
      toast.error('Rapor kaydedilemedi. Tekrar deneyin.')
    } finally {
      setIsSaving(false)
    }
  }

  const [isShareOpen, setIsShareOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const handleDelete = async () => {
    if (!report) return
    if (!confirm('Bu raporu silmek istediğinize emin misiniz?')) return

    setIsDeleting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Oturum açmanız gerekiyor.')
      const { error } = await supabase
        .from('reports')
        .delete()
        .eq('id', report.id)
        .eq('user_id', user.id)
      if (error) throw error
      toast.success('Rapor silindi.')
      router.replace('/dashboard/reports')
    } catch {
      toast.error('Rapor silinemedi. Lütfen tekrar deneyin.')
      setIsDeleting(false)
    }
  }

  const handleDownloadPDF = async () => {
    if (!report) return
    setIsDownloading(true)
    try {
      const safeName = sanitizePdfFilename(report.title, 'ISG_Saha_Denetim_Raporu')
      if (report.isg_data) {
        const doc = await generateISGReportPDF(report.isg_data)
        doc.save(`${safeName}.pdf`)
      } else {
        const doc = await generateTextReportPDF({
          title: report.title,
          type: report.type,
          content: report.content || '',
          created_at: report.created_at,
        })
        doc.save(`${safeName}.pdf`)
      }
      toast.success('PDF indirildi.')
    } catch {
      toast.error('PDF oluşturulamadı. Tekrar deneyin.')
    } finally {
      setIsDownloading(false)
    }
  }

  if (isLoading) {
    return <div className="field-page flex min-h-[55vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-emerald-800" aria-label="Rapor yükleniyor" /></div>
  }

  if (!report) return null

  const data = report.isg_data
  const info = data?.projectInfo

  return (
    <main className="field-page mx-auto flex w-full max-w-6xl flex-col gap-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/reports" className="inline-flex min-h-10 items-center gap-2 rounded-md px-2 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-950">
          <ArrowLeft size={16} /> Rapor arşivine dön
        </Link>
        <div className="flex flex-wrap gap-2">
          {isEditing ? (
            <>
              <Button type="button" variant="outline" onClick={() => { setEditContent(report.content || ''); setIsEditing(false) }} disabled={isSaving}><X size={16} /> Vazgeç</Button>
              <Button type="button" onClick={handleSaveText} disabled={isSaving}>{isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Kaydet</Button>
            </>
          ) : (
            <>
              {data ? (
                <Button asChild variant="outline"><Link href={`/dashboard/isg-denetim?reportId=${report.id}`}><Edit3 size={16} /> Saha bilgilerini düzenle</Link></Button>
              ) : (
                <Button type="button" variant="outline" onClick={() => setIsEditing(true)}><Edit3 size={16} /> Metni düzenle</Button>
              )}
              <Button type="button" variant="outline" onClick={() => setIsShareOpen(true)}><Share2 size={16} /> Paylaş</Button>
              <Button type="button" variant="outline" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Sil
              </Button>
              <Button type="button" onClick={handleDownloadPDF} disabled={isDownloading}>{isDownloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} PDF indir</Button>
            </>
          )}
        </div>
      </div>

      <header className="rounded-xl border border-stone-200 bg-[#fffdf8] p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl">
            <p className="field-page-kicker">{report.type === 'isg' ? 'İSG SAHA DENETİMİ' : 'RAPOR KAYDI'} <span className="mx-2 text-stone-300">/</span> {report.report_number || data?.reportNumber || 'ARŞİV'}</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">{report.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-stone-600">
              <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} /> {formatDate(info?.inspectionDate || report.created_at)}</span>
              {info?.companyName ? <span className="inline-flex items-center gap-1.5"><Building2 size={15} /> {info.companyName}</span> : null}
              {info?.location ? <span className="inline-flex items-center gap-1.5"><MapPin size={15} /> {info.location}</span> : null}
            </div>
          </div>
          {data ? (
            <div className="flex min-w-32 items-center gap-3 rounded-lg border border-stone-200 bg-white px-4 py-3">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-50 text-emerald-800"><ShieldCheck size={20} /></span>
              <span><strong className="block text-xl leading-none text-stone-900">{stats.total}</strong><small className="mt-1 block text-xs text-stone-500">Toplam bulgu</small></span>
            </div>
          ) : null}
        </div>
      </header>

      {data && info ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Rapor özeti">
            <SummaryTile label="Yüksek risk" value={stats.high} tone="red" icon={<AlertTriangle size={17} />} />
            <SummaryTile label="Açık aksiyon" value={stats.open} tone="amber" icon={<Clock3 size={17} />} />
            <SummaryTile label="Denetlenen çalışan" value={info.workerCount || '—'} tone="green" icon={<Users size={17} />} />
            <SummaryTile label="Denetim saati" value={info.inspectionTime || '—'} tone="neutral" icon={<CalendarDays size={17} />} />
          </section>

          <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-5 flex items-center justify-between gap-3 border-b border-stone-100 pb-4">
              <div><p className="field-page-kicker">SAHA BULGULARI</p><h2 className="text-xl font-semibold text-stone-900">Tespitler ve düzeltici faaliyetler</h2></div>
              <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600">{stats.total} kayıt</span>
            </div>
            <div className="space-y-5">
              {data.findings.map((finding, index) => (
                <article key={finding.id} className="overflow-hidden rounded-xl border border-stone-200 bg-[#fffdf9]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-4 py-3 sm:px-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">Bulgu {index + 1}</span>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${finding.riskLevel === 'high' ? 'bg-red-50 text-red-700' : finding.riskLevel === 'medium' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
                        {finding.riskLevel === 'high' ? 'Yüksek risk' : finding.riskLevel === 'medium' ? 'Orta risk' : 'Düşük risk'}
                      </span>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${finding.status === 'closed' ? 'text-emerald-700' : 'text-amber-800'}`}>
                      {finding.status === 'closed' ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}
                      {finding.status === 'closed' ? 'Giderildi' : 'Açık aksiyon'}
                    </span>
                  </div>
                  <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                    {finding.photoUrl ? <InspectionPhotoAnnotation photoUrl={finding.photoUrl} annotation={finding.photoAnnotation} label={`Bulgu ${index + 1}`} editable={false} /> : null}
                    <div className="space-y-4">
                      <div><p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Uygunsuzluk · {finding.location || 'Saha geneli'}</p><p className="mt-1.5 text-sm leading-6 text-stone-800">{finding.description || 'Açıklama eklenmemiş.'}</p></div>
                      <div className="rounded-lg border-l-2 border-emerald-700 bg-emerald-50/60 px-4 py-3"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">Önerilen düzeltici faaliyet</p><p className="mt-1 text-sm leading-6 text-stone-700">{finding.suggestedAction || 'Aksiyon belirtilmemiş.'}</p></div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div><p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Mevzuat</p><p className="mt-1 text-sm leading-5 text-stone-700">{finding.regulationRef || 'Belirtilmedi'}</p></div>
                        <div><p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Sorumlu ve termin</p><p className="mt-1 text-sm leading-5 text-stone-700">{finding.responsible || 'Atanmadı'} · {formatDate(finding.deadline)}</p></div>
                      </div>
                    </div>
                  </div>
                  {finding.resolvedPhotoUrl ? (
                    <div className="border-t border-stone-100 p-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Giderim fotoğrafı</p>
                      {/* Report photos may be stored as base64 or as user-provided URLs. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={finding.resolvedPhotoUrl} alt={`Bulgu ${index + 1} giderim fotoğrafı`} className="max-h-80 rounded-lg object-contain" />
                    </div>
                  ) : null}
                </article>
              ))}
              {data.findings.length === 0 ? <p className="rounded-lg bg-stone-50 p-5 text-sm text-stone-600">Bu raporda kayıtlı bulgu yok.</p> : null}
            </div>
          </section>

          {data.generalNotes ? <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7"><p className="field-page-kicker">GENEL DEĞERLENDİRME</p><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-stone-700">{data.generalNotes}</p></section> : null}

          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"><p className="field-page-kicker">DENETÇİ</p><div className="mt-3 flex items-start gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg bg-stone-100 text-stone-700"><HardHat size={19} /></span><div><strong className="text-sm text-stone-900">{data.signatures.inspectorName || info.inspectorName || 'Belirtilmedi'}</strong><p className="mt-1 text-sm text-stone-600">{data.signatures.inspectorTitle || info.inspectorTitle}</p>{info.inspectorCertificateNo ? <p className="mt-1 text-xs text-stone-500">Belge No: {info.inspectorCertificateNo}</p> : null}</div></div></div>
            <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"><p className="field-page-kicker">ŞANTİYE YETKİLİSİ</p><strong className="mt-3 block text-sm text-stone-900">{data.signatures.employerRepName || 'Belirtilmedi'}</strong><p className="mt-1 text-sm text-stone-600">{data.signatures.employerRepTitle || 'Unvan belirtilmedi'}</p></div>
          </section>
          {data.signatures.disclaimer ? <p className="px-1 text-xs leading-5 text-stone-500">{data.signatures.disclaimer}</p> : null}
        </>
      ) : (
        <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="mb-5 flex items-center gap-2 border-b border-stone-100 pb-4"><FileText size={18} className="text-emerald-800" /><h2 className="font-semibold text-stone-900">Rapor içeriği</h2></div>
          {report.input_text ? <div className="mb-6 rounded-lg bg-stone-50 p-4"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Girdi ve notlar</p><p className="whitespace-pre-wrap text-sm leading-6 text-stone-700">{report.input_text}</p></div> : null}
          {isEditing ? <Textarea aria-label="Rapor metni" className="min-h-[360px] text-sm leading-6" value={editContent} onChange={(event) => setEditContent(event.target.value)} /> : <FormattedReportText content={report.content || 'Bu rapor için içerik kaydedilmemiş.'} />}
        </section>
      )}

      <ReportShareDialog
        report={isShareOpen ? report : null}
        onOpenChange={setIsShareOpen}
        onShareStateChange={(_, updates) => {
          setReport((prev) => (prev ? { ...prev, ...updates } : prev))
        }}
      />
    </main>
  )
}

function SummaryTile({ label, value, tone, icon }: { label: string; value: string | number; tone: 'red' | 'amber' | 'green' | 'neutral'; icon: ReactNode }) {
  const styles = {
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-800',
    green: 'bg-emerald-50 text-emerald-800',
    neutral: 'bg-stone-100 text-stone-700',
  }
  return <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm"><span className={`grid h-10 w-10 place-items-center rounded-lg ${styles[tone]}`}>{icon}</span><span><small className="block text-xs text-stone-500">{label}</small><strong className="mt-0.5 block text-lg leading-tight text-stone-900">{value}</strong></span></div>
}
