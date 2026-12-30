'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Upload,
  Trash2,
  Plus,
  Save,
  FileText,
  Loader2,
  Building2,
  User,
  Sun,
  CloudRain,
  Cloud,
  Wind,
  Snowflake,
  Download,
  Camera,
  ChevronRight,
  ExternalLink,
  MapPin,
  Eye,
} from 'lucide-react'
import { generateISGReportPDF, sanitizePdfFilename } from '@/lib/isg-pdf'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import type { ISGFinding, ISGProjectInfo, ISGReportData, ISGRiskLevel, ISGSignatures } from '@/types/isg'
import { DEFAULT_ISG_DISCLAIMER } from '@/types/isg'
import Link from 'next/link'
import { InspectionPhotoAnnotation } from '@/components/features/inspection-photo-annotation'

const MAX_CLIENT_PHOTO_BYTES = 10 * 1024 * 1024
const ALLOWED_CLIENT_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])

const WEATHER_OPTIONS = [
  { label: 'Güneşli', icon: Sun },
  { label: 'Yağmurlu', icon: CloudRain },
  { label: 'Bulutlu', icon: Cloud },
  { label: 'Rüzgarlı', icon: Wind },
  { label: 'Karlı', icon: Snowflake },
]

function IsgDenetimContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const editingReportId = searchParams.get('reportId')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const [activeTab, setActiveTab] = useState('findings')
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null)

  // Report metadata state
  const [reportNumber, setReportNumber] = useState('')
  const [projectName, setProjectName] = useState('')
  const [location, setLocation] = useState('')
  const [weather, setWeather] = useState('Güneşli')
  const [workerCount, setWorkerCount] = useState<number | string>('')
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split('T')[0])
  const [inspectionTime, setInspectionTime] = useState('09:30 - 12:00')

  // Profile-based company & inspector info
  const [companyName, setCompanyName] = useState('')
  const [companyLogoUrl, setCompanyLogoUrl] = useState('')
  const [osgbName, setOsgbName] = useState('')
  const [osgbLogoUrl, setOsgbLogoUrl] = useState('')
  const [inspectorName, setInspectorName] = useState('')
  const [inspectorTitle, setInspectorTitle] = useState('İş Güvenliği Uzmanı')
  const [inspectorCertificateNo, setInspectorCertificateNo] = useState('')

  // Signatures & Notes
  const [employerRepName, setEmployerRepName] = useState('Şantiye Yetkilisi')
  const [employerRepTitle, setEmployerRepTitle] = useState('Şantiye Şefi / Proje Müdürü')
  const [generalNotes, setGeneralNotes] = useState('')

  // Findings list and upload queue
  const [findings, setFindings] = useState<ISGFinding[]>([])
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [uploadQueueCount, setUploadQueueCount] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingSavedReport, setIsLoadingSavedReport] = useState(Boolean(editingReportId))
  const [isExportingPDF, setIsExportingPDF] = useState(false)

  // Load an existing report for editing, or prepare a new report from the user's profile.
  useEffect(() => {
    let cancelled = false
    const year = new Date().getFullYear()

    async function loadUserProfile() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) return

        if (editingReportId) {
          setIsLoadingSavedReport(true)
          const { data: report, error } = await supabase
            .from('reports')
            .select('id, title, report_number, isg_data')
            .eq('id', editingReportId)
            .eq('user_id', user.id)
            .single()

          if (error || !report?.isg_data) {
            toast.error('Düzenlenecek saha raporu bulunamadı.')
            router.replace(`/dashboard/reports/${editingReportId}`)
            return
          }
          if (cancelled) return

          const saved = report.isg_data as ISGReportData
          const info = saved.projectInfo
          setReportNumber(saved.reportNumber || report.report_number || '')
          setProjectName(info.projectName || '')
          setLocation(info.location || '')
          setWeather(info.weather || 'Güneşli')
          setWorkerCount(info.workerCount ?? '')
          setInspectionDate(info.inspectionDate || new Date().toISOString().split('T')[0])
          setInspectionTime(info.inspectionTime || '')
          setCompanyName(info.companyName || '')
          setCompanyLogoUrl(info.companyLogoUrl || '')
          setOsgbName(info.osgbName || '')
          setOsgbLogoUrl(info.osgbLogoUrl || '')
          setInspectorName(info.inspectorName || saved.signatures?.inspectorName || '')
          setInspectorTitle(info.inspectorTitle || saved.signatures?.inspectorTitle || 'İş Güvenliği Uzmanı')
          setInspectorCertificateNo(info.inspectorCertificateNo || '')
          setEmployerRepName(saved.signatures?.employerRepName || '')
          setEmployerRepTitle(saved.signatures?.employerRepTitle || '')
          setGeneralNotes(saved.generalNotes || '')
          const savedFindings = saved.findings || []
          setFindings(savedFindings)
          setActiveFindingId(savedFindings[0]?.id ?? null)
          return
        }

        const randomSuffix = Math.floor(100 + Math.random() * 900)
        setReportNumber(`RAPOR-${year}-${randomSuffix}`)

        // Calculate next monotonic sequential report number for this user & year
        const { data: existingNumbers } = await supabase
          .from('reports')
          .select('report_number')
          .eq('user_id', user.id)
          .like('report_number', `RAPOR-${year}-%`)

        let maxSeq = 0
        const seqPattern = new RegExp(`^RAPOR-${year}-(\\d+)$`)
        for (const row of existingNumbers || []) {
          const match = typeof row.report_number === 'string' ? row.report_number.match(seqPattern) : null
          if (match) {
            const parsedSeq = Number.parseInt(match[1], 10)
            if (Number.isFinite(parsedSeq) && parsedSeq > maxSeq) {
              maxSeq = parsedSeq
            }
          }
        }
        const nextSeq = String(maxSeq + 1).padStart(3, '0')
        setReportNumber(`RAPOR-${year}-${nextSeq}`)

        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, company_name, company_logo_url, osgb_name, osgb_logo_url, inspector_title, certificate_no')
          .eq('id', user.id)
          .single()

        if (profile) {
          if (profile.full_name) setInspectorName(profile.full_name)
          if (profile.company_name) setCompanyName(profile.company_name)
          if (profile.company_logo_url) setCompanyLogoUrl(profile.company_logo_url)
          if (profile.osgb_name) setOsgbName(profile.osgb_name)
          if (profile.osgb_logo_url) setOsgbLogoUrl(profile.osgb_logo_url)
          if (profile.inspector_title) setInspectorTitle(profile.inspector_title)
          if (profile.certificate_no) setInspectorCertificateNo(profile.certificate_no)
        }
      } catch (err) {
        console.error('Profil yüklenirken hata:', err)
      }
    }

    loadUserProfile().finally(() => setIsLoadingSavedReport(false))
    return () => { cancelled = true }
  }, [editingReportId, router])

  // Handle uploading and analyzing photos with Gemini Vision
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const validFiles: File[] = []
    for (const file of Array.from(files)) {
      if (file.type && !ALLOWED_CLIENT_IMAGE_TYPES.has(file.type.toLowerCase())) {
        toast.error(`${file.name}: Yalnızca JPEG, PNG veya WEBP fotoğrafları yüklenebilir.`)
        continue
      }
      if (file.size <= 0 || file.size > MAX_CLIENT_PHOTO_BYTES) {
        toast.error(`${file.name}: Fotoğraf boyutu en fazla 10MB olabilir.`)
        continue
      }
      validFiles.push(file)
    }

    if (fileInputRef.current) fileInputRef.current.value = ''
    if (cameraInputRef.current) cameraInputRef.current.value = ''

    if (validFiles.length === 0) return

    setIsAnalyzing(true)
    setUploadQueueCount(validFiles.length)

    toast.info(`${validFiles.length} adet fotoğraf yüklendi, yapay zeka mevzuat analizi başlatılıyor...`)

    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i]
        const formData = new FormData()
        formData.append('photo', file)
        formData.append('projectContext', projectName || 'Genel İnşaat ve Sanayi Sahası')
        formData.append('location', location || 'Saha Genel')

        try {
          const res = await fetch('/api/isg/analyze-photo', {
            method: 'POST',
            body: formData,
          })

          const data = await res.json()

          if (!res.ok || data.error) {
            throw new Error(data.error || 'Fotoğraf analiz edilemedi.')
          }

          if (data.finding) {
            setFindings((prev) => [...prev, data.finding])
            setActiveFindingId(data.finding.id)
            toast.success(`Fotoğraf #${i + 1} analiz edildi: ${data.finding.riskLevel.toUpperCase()} RİSK`)
          }
        } catch (err) {
          toast.error(`Fotoğraf #${i + 1} analiz edilirken hata: ${(err as Error).message}`)
        } finally {
          setUploadQueueCount((prev) => Math.max(0, prev - 1))
        }
      }
    } finally {
      setIsAnalyzing(false)
    }
  }

  // Add a manual finding without photo
  const handleAddManualFinding = () => {
    const deadline = new Date()
    deadline.setDate(deadline.getDate() + 3)
    const newFinding: ISGFinding = {
      id: `f-manual-${Date.now()}`,
      location: location || 'Saha Genel',
      description: '',
      regulationRef: '6331 Sayılı İSG Kanunu ve İlgili Yönetmelikler',
      riskLevel: 'medium',
      suggestedAction: '',
      responsible: 'Saha Şefi',
      deadline: deadline.toISOString().split('T')[0],
      status: 'open',
    }
    setFindings((prev) => [...prev, newFinding])
    setActiveFindingId(newFinding.id)
  }

  // Update a finding field
  const handleUpdateFinding = <K extends keyof ISGFinding>(id: string, field: K, value: ISGFinding[K]) => {
    setFindings((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    )
  }

  // Delete a finding
  const handleDeleteFinding = (id: string) => {
    setFindings((prev) => prev.filter((item) => item.id !== id))
    if (activeFindingId === id) {
      const remaining = findings.filter((item) => item.id !== id)
      setActiveFindingId(remaining[0]?.id ?? null)
    }
    toast.success('Bulgu listeden kaldırıldı.')
  }

  // Summary counts
  const stats = useMemo(() => {
    const high = findings.filter((f) => f.riskLevel === 'high').length
    const medium = findings.filter((f) => f.riskLevel === 'medium').length
    const low = findings.filter((f) => f.riskLevel === 'low').length
    const open = findings.filter((f) => f.status === 'open').length
    const closed = findings.filter((f) => f.status === 'closed').length
    return { total: findings.length, high, medium, low, open, closed }
  }, [findings])

  const activeFinding = findings.find((finding) => finding.id === activeFindingId) ?? findings[0] ?? null

  // Build current report data object
  const buildCurrentReportData = (): ISGReportData => {
    const projectInfo: ISGProjectInfo = {
      projectName: projectName.trim() || 'İsimsiz Saha Denetimi',
      location: location.trim() || 'Belirtilmedi',
      inspectionDate: inspectionDate,
      inspectionTime: inspectionTime,
      weather: weather,
      workerCount: workerCount ? Number(workerCount) : '-',
      companyName: companyName || 'Firma Adı',
      companyLogoUrl: companyLogoUrl || undefined,
      osgbName: osgbName || 'OSGB Birimi',
      osgbLogoUrl: osgbLogoUrl || undefined,
      inspectorName: inspectorName || 'İş Güvenliği Uzmanı',
      inspectorTitle: inspectorTitle,
      inspectorCertificateNo: inspectorCertificateNo || undefined,
    }

    const signatures: ISGSignatures = {
      inspectorName: inspectorName || 'İSG Uzmanı',
      inspectorTitle: inspectorTitle,
      employerRepName: employerRepName || 'Şantiye Yetkilisi',
      employerRepTitle: employerRepTitle || 'Şantiye Şefi',
      disclaimer: DEFAULT_ISG_DISCLAIMER,
    }

    return {
      reportNumber: reportNumber,
      projectInfo,
      findings,
      signatures,
      generalNotes: generalNotes.trim() || undefined,
    }
  }

  // Generate & Download PDF on client
  const handleDownloadCurrentPDF = async () => {
    if (findings.length === 0) {
      toast.error('PDF oluşturmak için en az 1 bulgu veya fotoğraf eklemelisiniz.')
      return
    }

    setIsExportingPDF(true)
    const toastId = toast.loading('Resmi İSG Denetim Raporu PDF formatında hazırlanıyor...')

    try {
      const reportData = buildCurrentReportData()
      const doc = await generateISGReportPDF(reportData)
      const fileName = `${sanitizePdfFilename(reportNumber, 'ISG-Rapor')}_${sanitizePdfFilename(projectName, 'Denetim')}.pdf`
      doc.save(fileName)
      toast.success('Resmî PDF başarıyla indirildi.', { id: toastId })
    } catch (err) {
      console.error('PDF Generation Error:', err)
      toast.error('PDF oluşturulurken bir hata oluştu. Lütfen tekrar deneyin.', { id: toastId })
    } finally {
      setIsExportingPDF(false)
    }
  }

  // Save report to Supabase
  const handleSaveReport = async () => {
    if (!projectName.trim()) {
      toast.error('Lütfen bir şantiye / proje adı girin.')
      setActiveTab('details')
      return
    }

    if (findings.length === 0) {
      toast.error('Kaydetmeden önce en az bir bulgu veya fotoğraf ekleyin.')
      setActiveTab('findings')
      return
    }

    setIsSaving(true)
    const toastId = toast.loading('Saha denetim raporu kaydediliyor...')

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        throw new Error('Oturum açmanız gerekiyor.')
      }

      const reportData = buildCurrentReportData()

      // Generate a markdown overview for text search and fallback
      const findingsSummary = findings
        .map(
          (f, idx) =>
            `### Bulgu ${idx + 1}: ${f.location || 'Saha Genel'} [${f.riskLevel.toUpperCase()}]\n` +
            `* **Uygunsuzluk:** ${f.description}\n` +
            `* **Mevzuat:** ${f.regulationRef}\n` +
            `* **Aksiyon:** ${f.suggestedAction}\n` +
            `* **Sorumlu:** ${f.responsible} | **Termin:** ${f.deadline}\n`
        )
        .join('\n')

      const markdownContent = `# ${reportData.projectInfo.projectName} - Saha Denetim Raporu\n` +
        `**Rapor No:** ${reportData.reportNumber} | **Tarih:** ${reportData.projectInfo.inspectionDate}\n` +
        `**Denetçi:** ${reportData.projectInfo.inspectorName} (${reportData.projectInfo.inspectorTitle})\n\n` +
        `---\n\n## Bulgular ve Uygunsuzluklar\n\n${findingsSummary}\n\n` +
        `---\n\n## Genel Değerlendirme\n${generalNotes || 'Özel bir not belirtilmedi.'}`

      const reportPayload = {
          user_id: user.id,
          title: `${projectName} - Saha Denetimi`,
          type: 'isg',
          report_number: reportNumber,
          content: markdownContent,
          isg_data: reportData,
          status: 'completed',
      }
      const saveQuery = editingReportId
        ? supabase.from('reports').update(reportPayload).eq('id', editingReportId).eq('user_id', user.id).select().single()
        : supabase.from('reports').insert(reportPayload).select().single()
      const { data: savedReport, error } = await saveQuery

      if (error) throw error

      toast.success('Rapor başarıyla kaydedildi!', { id: toastId })
      router.push(`/dashboard/reports/${savedReport.id}`)
    } catch (err) {
      console.error('Save Error:', err)
      toast.error('Rapor kaydedilemedi: ' + (err as Error).message, { id: toastId })
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoadingSavedReport) {
    return <div className="field-page flex min-h-[55vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-emerald-800" aria-label="Saha raporu yükleniyor" /></div>
  }

  return (
    <div className="field-page inspection-page flex flex-col gap-6 w-full pb-16">
      {/* Hidden file inputs */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        multiple
        onChange={handlePhotoUpload}
        className="hidden"
      />
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*"
        capture="environment"
        onChange={handlePhotoUpload}
        className="hidden"
      />

      {/* Header Area */}
      <div className="inspection-page-heading">
        <div>
          <div className="flex items-center gap-2">
            <p className="field-page-kicker">RESMİ SAHA DENETİMİ</p>
            <Badge variant="secondary" className="font-mono text-[11px] font-semibold">
              {reportNumber}
            </Badge>
          </div>
          <h1>{editingReportId ? 'Saha Raporunu Düzenle' : 'Yeni Saha Raporu'}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Fotoğrafları inceleyin, riskli alanları işaretleyin ve raporunuzu tamamlayın.
          </p>
        </div>

        {/* Primary Action Buttons */}
        <div className="inspection-page-actions">
          <Button
            variant="outline"
            onClick={handleDownloadCurrentPDF}
            disabled={isExportingPDF || isAnalyzing || findings.length === 0}
            className="font-medium text-xs sm:text-sm gap-1.5"
          >
            {isExportingPDF ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            PDF İndir
          </Button>

          <Button
            onClick={handleSaveReport}
            disabled={isSaving || isAnalyzing}
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-medium text-xs sm:text-sm gap-1.5 shadow-sm"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {editingReportId ? 'Değişiklikleri kaydet' : 'Raporu Kaydet'}
          </Button>
        </div>
      </div>

      {/* Quick Project Summary Card */}
      <div className="inspection-quick-meta">
            <div className="space-y-1">
              <Label htmlFor="quickProjectName" className="text-xs font-semibold text-muted-foreground">
                Şantiye / Proje Adı <span className="text-red-500">*</span>
              </Label>
              <Input
                id="quickProjectName"
                placeholder="Örn: Bölen Otomotiv Yeni Depo İnşaatı"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="font-semibold text-sm h-9"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="quickLocation" className="text-xs font-semibold text-muted-foreground">
                Konum / İlçe
              </Label>
              <Input
                id="quickLocation"
                placeholder="Örn: Bolu / OSB"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="text-xs sm:text-sm h-9"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="quickDate" className="text-xs font-semibold text-muted-foreground">
                Denetim Tarihi
              </Label>
              <Input
                id="quickDate"
                type="date"
                value={inspectionDate}
                onChange={(e) => setInspectionDate(e.target.value)}
                className="text-xs sm:text-sm h-9"
              />
            </div>
      </div>

      {/* Main Tabs Flow */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="inspection-step-nav">
          <TabsTrigger value="findings"><span className="inspection-step-number">1</span><span className="inspection-step-copy"><span className="inspection-step-full">Fotoğraflar & Bulgular</span><span className="inspection-step-short">Fotoğraflar</span><small>{findings.length ? `${findings.length} bulgu` : 'Fotoğraf yükle ve incele'}</small></span></TabsTrigger>
          <TabsTrigger value="details"><span className="inspection-step-number">2</span><span className="inspection-step-copy"><span className="inspection-step-full">Rapor bilgileri</span><span className="inspection-step-short">Bilgiler</span><small>Şantiye ve denetim künyesi</small></span></TabsTrigger>
          <TabsTrigger value="signatures"><span className="inspection-step-number">3</span><span className="inspection-step-copy"><span className="inspection-step-full">İmza & notlar</span><span className="inspection-step-short">İmza</span><small>Yetkililer ve değerlendirme</small></span></TabsTrigger>
          <TabsTrigger value="review"><span className="inspection-step-number">4</span><span className="inspection-step-copy"><span className="inspection-step-full">Rapor önizleme</span><span className="inspection-step-short">Önizleme</span><small>Kaydetmeden önce kontrol edin</small></span></TabsTrigger>
        </TabsList>

        {/* ---------------- TAB 1: BULGULAR & FOTOĞRAFLAR ---------------- */}
        <TabsContent value="findings" className="space-y-6 mt-0">
          <div className="inspection-upload-bar">
            <div className="inspection-upload-copy">
              <span className="inspection-upload-mark">{isAnalyzing ? <Loader2 size={17} className="animate-spin" /> : <Camera size={17} />}</span>
              <div>
                <strong>{isAnalyzing ? `Fotoğraflar analiz ediliyor · ${uploadQueueCount} kaldı` : 'Saha fotoğrafları'}</strong>
                <small>Yüklenen her fotoğraf için AI bulgu ve mevzuat önerisi hazırlar; riskli alanı siz işaretleyebilirsiniz.</small>
              </div>
            </div>
            <div className="inspection-upload-actions">
              <Button type="button" variant="outline" onClick={() => cameraInputRef.current?.click()} disabled={isAnalyzing}>
                <Camera size={15} /> Kamerayı aç
              </Button>
              <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={isAnalyzing}>
                <Upload size={15} /> Fotoğraf ekle
              </Button>
            </div>
          </div>
          {isAnalyzing ? <div className="inspection-analysis-progress" role="progressbar" aria-label="Fotoğraflar analiz ediliyor"><span /></div> : null}

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="field-page-kicker">TESPİT DOSYASI</p>
              <strong className="text-sm">{findings.length} bulgu · {stats.high} yüksek risk</strong>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleAddManualFinding}>
              <Plus size={14} /> Manuel bulgu ekle
            </Button>
          </div>

          {activeFinding ? (
            <section className="inspection-workbench" aria-label="Seçili saha bulgusu">
              <div className="inspection-evidence-pane">
                <div className="inspection-pane-heading">
                  <h2>Fotoğraf ve kanıt</h2>
                  <span>{findings.indexOf(activeFinding) + 1} / {findings.length}</span>
                </div>
                {activeFinding.photoUrl ? (
                  <InspectionPhotoAnnotation
                    photoUrl={activeFinding.photoUrl}
                    annotation={activeFinding.photoAnnotation}
                    label={`BULGU ${findings.indexOf(activeFinding) + 1}`}
                    onChange={(annotation) => handleUpdateFinding(activeFinding.id, 'photoAnnotation', annotation)}
                  />
                ) : (
                  <div className="inspection-no-photo">
                    <div>
                      <strong>Bu manuel bulguya bağlı fotoğraf yok</strong>
                      <p>Fotoğraf ekleyip analiz ettirebilir veya bu bulguyu metinle tamamlayabilirsiniz.</p>
                    </div>
                  </div>
                )}
                {findings.some((item) => item.photoUrl) ? (
                  <div className="inspection-photo-rail" aria-label="Bulgu fotoğrafları">
                    {findings.filter((item) => item.photoUrl).map((item, index) => (
                      <button
                        type="button"
                        key={item.id}
                        className="inspection-photo-thumb"
                        aria-pressed={item.id === activeFinding.id}
                        onClick={() => setActiveFindingId(item.id)}
                        aria-label={`${index + 1}. bulguyu seç: ${item.description || 'Yeni bulgu'}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.photoUrl} alt="" />
                        <span>Fotoğraf {index + 1}{item.photoAnnotation ? ' · işaretli' : ''}</span>
                      </button>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={isAnalyzing}>
                      <Plus size={14} /> Ekle
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="inspection-detail-pane">
                <div className="inspection-detail-top">
                  <div>
                    <p className="inspection-finding-counter">BULGU {findings.indexOf(activeFinding) + 1} / {findings.length}</p>
                    <h2>{activeFinding.description.split(/[.!?]/)[0] || 'Yeni saha bulgusu'}</h2>
                    <p className="inspection-location"><MapPin size={13} /> {activeFinding.location || location || 'Saha konumu ekleyin'}</p>
                  </div>
                  <span className="inspection-risk-pill" data-risk={activeFinding.riskLevel}>
                    {activeFinding.riskLevel === 'high' ? 'YÜKSEK RİSK' : activeFinding.riskLevel === 'medium' ? 'ORTA RİSK' : 'DÜŞÜK RİSK'}
                  </span>
                </div>

                <div className="inspection-edit-fields">
                  <div>
                    <Label>Şantiye içi konum</Label>
                    <Input value={activeFinding.location || ''} placeholder="A Blok · 3. kat · kuzey cephe" onChange={(event) => handleUpdateFinding(activeFinding.id, 'location', event.target.value)} />
                  </div>
                  <div>
                    <Label>Uygunsuzluk tespiti</Label>
                    <Textarea rows={2} value={activeFinding.description} onChange={(event) => handleUpdateFinding(activeFinding.id, 'description', event.target.value)} />
                  </div>
                  <div>
                    <Label>İlgili mevzuat</Label>
                    <Input value={activeFinding.regulationRef} onChange={(event) => handleUpdateFinding(activeFinding.id, 'regulationRef', event.target.value)} />
                  </div>
                  <div>
                    <Label>Düzeltici faaliyet</Label>
                    <Textarea rows={2} value={activeFinding.suggestedAction} onChange={(event) => handleUpdateFinding(activeFinding.id, 'suggestedAction', event.target.value)} />
                  </div>
                  <div className="inspection-edit-meta">
                    <div>
                      <Label>Sorumlu</Label>
                      <Input value={activeFinding.responsible} onChange={(event) => handleUpdateFinding(activeFinding.id, 'responsible', event.target.value)} />
                    </div>
                    <div>
                      <Label>Termin</Label>
                      <Input type="date" value={activeFinding.deadline} onChange={(event) => handleUpdateFinding(activeFinding.id, 'deadline', event.target.value)} />
                    </div>
                  </div>
                  <div className="inspection-edit-meta">
                    <div>
                      <Label>Risk seviyesi</Label>
                      <Select value={activeFinding.riskLevel} onValueChange={(value: ISGRiskLevel) => handleUpdateFinding(activeFinding.id, 'riskLevel', value)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="high">Yüksek risk</SelectItem>
                          <SelectItem value="medium">Orta risk</SelectItem>
                          <SelectItem value="low">Düşük risk</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Aksiyon durumu</Label>
                      <Select value={activeFinding.status} onValueChange={(value: 'open' | 'closed') => handleUpdateFinding(activeFinding.id, 'status', value)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open">Açık</SelectItem>
                          <SelectItem value="closed">Giderildi</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="sm" className="justify-self-start text-red-700" onClick={() => handleDeleteFinding(activeFinding.id)}>
                    <Trash2 size={14} /> Bu bulguyu sil
                  </Button>
                </div>
              </div>
            </section>
          ) : (
            <section className="inspection-empty-workbench">
              <div className="inspection-sample-visual">
                <span>İŞARETLEME ÖRNEĞİ · RAPORDA FOTOĞRAF</span>
                <div className="inspection-sample-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/inspection/iskele-kenar-koruma.jpg" alt="İskele kenarında korkuluk eksikliğini gösteren örnek saha fotoğrafı" />
                  <span className="inspection-sample-box" aria-hidden="true"><span>01</span></span>
                </div>
              </div>
              <div>
                <p className="field-page-kicker">FOTOĞRAFLA BAŞLAYIN</p>
                <h2>Kanıtı bulguya dönüştürün.</h2>
                <p>Fotoğraf eklediğinizde AI tespit ve mevzuat önerir. Riskli alanı fotoğraf üzerinde siz belirleyebilir, rapora işaretli olarak ekleyebilirsiniz.</p>
                <div className="inspection-upload-actions">
                  <Button type="button" onClick={() => cameraInputRef.current?.click()} disabled={isAnalyzing}><Camera size={15} /> Kamerayı aç</Button>
                  <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isAnalyzing}><Upload size={15} /> Fotoğraf seç</Button>
                </div>
              </div>
            </section>
          )}

          {findings.length > 1 ? (
            <div className="inspection-finding-index" aria-label="Tüm saha bulguları">
              {findings.map((item, index) => (
                <button type="button" key={item.id} aria-pressed={item.id === activeFinding?.id} onClick={() => setActiveFindingId(item.id)}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <span><strong>{item.description.split(/[.!?]/)[0] || 'Yeni saha bulgusu'}</strong><small>{item.location || 'Konum eklenmedi'} · {item.status === 'open' ? 'Açık aksiyon' : 'Giderildi'}</small></span>
                  <em>{item.riskLevel === 'high' ? 'ACİL' : item.riskLevel === 'medium' ? 'ORTA' : 'DÜŞÜK'}</em>
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex justify-end pt-1">
            <Button type="button" onClick={() => setActiveTab('details')}>Rapor bilgilerine geç <ChevronRight size={15} /></Button>
          </div>

        </TabsContent>

        {/* ---------------- TAB 2: ŞANTİYE & KÜNYE DETAYLARI ---------------- */}
        <TabsContent value="details" className="space-y-6 mt-0">
          <Card className="border-border/60 shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" />
                Şantiye ve Denetim Parametreleri
              </CardTitle>
              <CardDescription>Resmi rapor başlığında ve denetim künyesinde yer alacak detaylar.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="projectNameFull">Şantiye / Proje Adı <span className="text-red-500">*</span></Label>
                  <Input
                    id="projectNameFull"
                    placeholder="Örn: Bölen Otomotiv Yeni Depo İnşaatı"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="locationFull">Saha Konumu / İlçe - İl</Label>
                  <Input
                    id="locationFull"
                    placeholder="Örn: Bolu Merkez / Organize Sanayi"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="dateFull">Denetim Tarihi</Label>
                  <Input
                    id="dateFull"
                    type="date"
                    value={inspectionDate}
                    onChange={(e) => setInspectionDate(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Hava Durumu</Label>
                  <Select value={weather} onValueChange={setWeather}>
                    <SelectTrigger>
                      <SelectValue placeholder="Seçiniz" />
                    </SelectTrigger>
                    <SelectContent>
                      {WEATHER_OPTIONS.map((opt) => (
                        <SelectItem key={opt.label} value={opt.label}>
                          <div className="flex items-center gap-2">
                            <opt.icon className="h-4 w-4 text-primary" />
                            <span>{opt.label}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="workerCountFull">Çalışan Sayısı</Label>
                  <Input
                    id="workerCountFull"
                    type="number"
                    placeholder="Örn: 45"
                    value={workerCount}
                    onChange={(e) => setWorkerCount(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="inspectionTimeFull">Saat Aralığı</Label>
                  <Input
                    id="inspectionTimeFull"
                    placeholder="09:30 - 12:00"
                    value={inspectionTime}
                    onChange={(e) => setInspectionTime(e.target.value)}
                  />
                </div>
              </div>

              <div className="pt-3 border-t text-xs text-muted-foreground flex flex-wrap gap-4 items-center justify-between">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <span>Kayıtlı Denetçi: <strong>{inspectorName || 'Belirtilmedi'}</strong> ({inspectorTitle})</span>
                </div>
                <Link href="/dashboard/settings" className="text-primary hover:underline font-semibold inline-flex items-center gap-1">
                  Logo ve Firma Bilgilerini Ayarla <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-between items-center pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setActiveTab('findings')}
              className="text-xs font-medium"
            >
              ← Bulgulara Dön
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setActiveTab('signatures')}
              className="text-xs font-medium"
            >
              İmza ve notlara ilerle →
            </Button>
          </div>
        </TabsContent>

        {/* ---------------- TAB 3: İMZA & DEĞERLENDİRME ---------------- */}
        <TabsContent value="signatures" className="space-y-6 mt-0">
          <Card className="border-border/60 shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Resmi Rapor İmzacıları & Genel Değerlendirme
              </CardTitle>
              <CardDescription>PDF çıktısının altında yer alacak tebellüğ ve onay bilgileri.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-3 border p-4 rounded-xl bg-muted/10">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                    Tespit Eden (İSG Uzmanı)
                  </span>
                  <div className="space-y-1">
                    <Label className="text-xs">Adı Soyadı</Label>
                    <Input
                      value={inspectorName}
                      onChange={(e) => setInspectorName(e.target.value)}
                      placeholder="İSG Uzmanı Adı"
                      className="h-9 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Unvanı</Label>
                    <Input
                      value={inspectorTitle}
                      onChange={(e) => setInspectorTitle(e.target.value)}
                      placeholder="A Sınıfı İSG Uzmanı"
                      className="h-9 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-3 border p-4 rounded-xl bg-muted/10">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">
                    Tebellüğ Eden (Şantiye Yetkilisi)
                  </span>
                  <div className="space-y-1">
                    <Label className="text-xs">Yetkili Adı Soyadı</Label>
                    <Input
                      value={employerRepName}
                      onChange={(e) => setEmployerRepName(e.target.value)}
                      placeholder="Örn: Ahmet Yılmaz"
                      className="h-9 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Yetkili Unvanı</Label>
                    <Input
                      value={employerRepTitle}
                      onChange={(e) => setEmployerRepTitle(e.target.value)}
                      placeholder="Örn: Şantiye Şefi / Proje Müdürü"
                      className="h-9 text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="generalNotesFull" className="text-xs font-semibold">
                  Genel Denetim Değerlendirme Notu (Opsiyonel)
                </Label>
                <Textarea
                  id="generalNotesFull"
                  placeholder="Sahadaki genel İSG durumuna ilişkin ilave değerlendirme ve tavsiyeler..."
                  value={generalNotes}
                  onChange={(e) => setGeneralNotes(e.target.value)}
                  rows={3}
                  className="text-xs sm:text-sm"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-muted/30 text-[11px] text-muted-foreground leading-relaxed border">
                <strong>Yasal Bildirim:</strong> {DEFAULT_ISG_DISCLAIMER}
              </div>
            </CardContent>
          </Card>

          {/* Bottom Save Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
                onClick={() => setActiveTab('details')}
              className="text-xs font-medium w-full sm:w-auto"
            >
              ← Rapor bilgilerine dön
            </Button>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button
                variant="outline"
                onClick={handleDownloadCurrentPDF}
                disabled={isExportingPDF || isAnalyzing || findings.length === 0}
                className="font-medium text-xs sm:text-sm h-10 gap-1.5"
              >
                {isExportingPDF ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                PDF İndir
              </Button>
              <Button
                onClick={() => setActiveTab('review')}
                disabled={isAnalyzing}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-xs sm:text-sm h-10 px-6 gap-2 shadow-sm"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Önizlemeye geç →
              </Button>
            </div>
          </div>
        </TabsContent>
        <TabsContent value="review" className="inspection-review">
          <article className="inspection-review-sheet">
            <header>
              <div>
                <p className="field-page-kicker">İSG SAHA ASİSTANI · {reportNumber}</p>
                <h2>Saha Denetim Raporu</h2>
              </div>
              <span className="inspection-risk-pill" data-risk={stats.high ? 'high' : stats.medium ? 'medium' : 'low'}>
                {stats.total} bulgu · {stats.high} yüksek risk
              </span>
            </header>
            <div className="inspection-review-meta">
              <strong>{projectName || 'Şantiye adı eklenmedi'}</strong>
              <p>{location || 'Konum belirtilmedi'} · {inspectionDate} · {weather} · {workerCount || '—'} çalışan</p>
              <p>Hazırlayan: {inspectorName || 'İş Güvenliği Uzmanı'} · {inspectorTitle}</p>
            </div>
            <h3>Tespitler ve düzeltici faaliyetler</h3>
            {findings.length ? findings.map((item, index) => (
              <section className="inspection-review-finding" key={item.id}>
                {item.photoUrl ? (
                  <InspectionPhotoAnnotation
                    photoUrl={item.photoUrl}
                    annotation={item.photoAnnotation}
                    label={`BULGU ${index + 1}`}
                    editable={false}
                  />
                ) : <div className="inspection-review-photo-empty">Fotoğraf eklenmedi</div>}
                <div>
                  <p className="inspection-finding-counter">BULGU {index + 1} · {item.riskLevel === 'high' ? 'YÜKSEK RİSK' : item.riskLevel === 'medium' ? 'ORTA RİSK' : 'DÜŞÜK RİSK'}</p>
                  <h3>{item.description || 'Uygunsuzluk açıklaması girilmedi'}</h3>
                  <p><strong>Konum:</strong> {item.location || 'Saha genel'}</p>
                  <p><strong>Mevzuat:</strong> {item.regulationRef}</p>
                  <p><strong>Düzeltici faaliyet:</strong> {item.suggestedAction}</p>
                  <p><strong>Sorumlu:</strong> {item.responsible} · <strong>Termin:</strong> {item.deadline}</p>
                </div>
              </section>
            )) : <p>Önizleme için önce en az bir bulgu ekleyin.</p>}
            {generalNotes ? <div className="inspection-review-notes"><strong>Genel değerlendirme</strong><p>{generalNotes}</p></div> : null}
            <footer className="inspection-review-signatures">
              <span><strong>İSG Uzmanı</strong>{inspectorName || 'Ad Soyad'}<small>{inspectorTitle}</small></span>
              <span><strong>Şantiye Yetkilisi</strong>{employerRepName}<small>{employerRepTitle}</small></span>
            </footer>
          </article>
          <aside className="inspection-review-side">
            <div>
              <p className="field-page-kicker">SON KONTROL</p>
              <h2>Rapor hazır mı?</h2>
              <p className="text-sm text-muted-foreground">PDF çıktısını indirmeden veya raporu kaydetmeden önce bilgileri kontrol edin.</p>
            </div>
            <Button type="button" onClick={handleDownloadCurrentPDF} disabled={isExportingPDF || isAnalyzing || findings.length === 0}>
              {isExportingPDF ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} PDF’yi indir
            </Button>
            <Button type="button" variant="outline" onClick={handleSaveReport} disabled={isSaving || isAnalyzing}>
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {editingReportId ? 'Değişiklikleri kaydet' : 'Raporu kaydet'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setActiveTab('signatures')}>
              <Eye className="h-4 w-4" /> İmza ve notları düzenle
            </Button>
          </aside>
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default function IsgDenetimPage() {
  return (
    <Suspense
      fallback={
        <div className="field-page flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <IsgDenetimContent />
    </Suspense>
  )
}
