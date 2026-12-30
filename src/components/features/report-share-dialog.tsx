'use client'

import { useState } from 'react'
import { Copy, Globe, Link as LinkIcon, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

export interface ShareableReportInfo {
  id: string
  title: string
  is_public?: boolean
  share_token?: string | null
  share_expires_at?: string | null
}

interface ReportShareDialogProps {
  report: ShareableReportInfo | null
  onOpenChange: (open: boolean) => void
  onShareStateChange?: (
    reportId: string,
    updates: { is_public: boolean; share_token?: string; share_expires_at?: string | null }
  ) => void
}

export function ReportShareDialog({
  report,
  onOpenChange,
  onShareStateChange,
}: ReportShareDialogProps) {
  const [isShareLoading, setIsShareLoading] = useState(false)

  const handleShareToggle = async (target: ShareableReportInfo, enable: boolean) => {
    setIsShareLoading(true)
    try {
      const res = await fetch(`/api/reports/${target.id}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: enable ? 'enable' : 'disable' }),
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Paylaşım işlemi başarısız oldu.')
      }

      onShareStateChange?.(target.id, {
        is_public: enable,
        share_token: data.share_token || target.share_token || undefined,
        share_expires_at: enable ? data.share_expires_at || target.share_expires_at || null : null,
      })

      toast.success(enable ? 'Rapor paylaşıma açıldı.' : 'Rapor paylaşıma kapatıldı.')
    } catch (error) {
      toast.error((error as Error).message || 'Paylaşım ayarları güncellenemedi.')
    } finally {
      setIsShareLoading(false)
    }
  }

  const copyShareLink = async (token?: string | null) => {
    if (!token) return
    const url = `${window.location.origin}/r/${token}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Bağlantı panoya kopyalandı.')
    } catch {
      toast.error('Bağlantı kopyalanamadı. Lütfen bağlantıyı elle seçin.')
    }
  }

  const shareUrl =
    report?.share_token && typeof window !== 'undefined'
      ? `${window.location.origin}/r/${report.share_token}`
      : report?.share_token
        ? `/r/${report.share_token}`
        : ''

  return (
    <Dialog open={!!report} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rapor Paylaşımı</DialogTitle>
          <DialogDescription>
            Bu raporu geçerlilik süresi sınırlı bir bağlantıyla dış paydaşlarla paylaşın.
          </DialogDescription>
        </DialogHeader>

        {report ? (
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/50 p-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium leading-none">Herkese Açık Erişim</p>
                <p className="text-sm text-muted-foreground">
                  Bağlantıya sahip olan kişiler oturum açmadan raporu görüntüleyebilir.
                </p>
              </div>
              <Button
                size="sm"
                variant={report.is_public ? 'destructive' : 'default'}
                onClick={() => handleShareToggle(report, !report.is_public)}
                disabled={isShareLoading}
              >
                {isShareLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : report.is_public ? (
                  'Kapat'
                ) : (
                  'Aç'
                )}
              </Button>
            </div>

            {report.is_public && report.share_token ? (
              <div className="space-y-2">
                <label className="text-sm font-medium">Paylaşım Bağlantısı</label>
                <div className="flex space-x-2">
                  <div className="relative flex-1">
                    <LinkIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input readOnly value={shareUrl} className="bg-muted pl-9" />
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    onClick={() => copyShareLink(report.share_token)}
                    title="Bağlantıyı kopyala"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button type="button" size="icon" variant="outline" asChild title="Yeni sekmede aç">
                    <a
                      href={`/r/${report.share_token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Globe className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
                <div className="flex items-center gap-2 rounded border border-field-gold/40 bg-field-yellow/15 p-2 text-xs text-field-gold">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>Bağlantıya sahip olan herkes raporu görüntüleyebilir ve PDF olarak indirebilir.</span>
                </div>
                {report.share_expires_at ? (
                  <p className="text-xs text-muted-foreground">
                    Bağlantı geçerlilik sonu:{' '}
                    {new Date(report.share_expires_at).toLocaleString('tr-TR')}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
