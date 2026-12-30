import Link from 'next/link'
import { ArrowLeft, HardHat } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const metadata = {
  title: 'Kullanım Şartları | İSG Saha Asistanı',
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#f9f8f0] text-[#27352c]">
      <header className="border-b border-[#405744]/15 bg-[#f9f8f0]/90 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#405744] text-[#f7f5ee]">
              <HardHat size={18} />
            </span>
            <span>İSG SAHA ASİSTANI</span>
          </Link>
          <Button variant="outline" size="sm" asChild>
            <Link href="/login">
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Giriş Ekranına Dön
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12 space-y-8">
        <div className="space-y-2 border-b border-[#405744]/15 pb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#405744]">
            Yasal Bilgilendirme
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Kullanım Şartları</h1>
          <p className="text-sm text-[#405344]">Son güncelleme: Kasım 2026</p>
        </div>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">1. Hizmetin Kapsamı</h2>
          <p>
            İSG Saha Asistanı, iş sağlığı ve güvenliği (İSG) profesyonellerinin ve OSGB
            ekiplerinin saha denetim fotoğraflarını düzenlemesine, taslak bulgu notları
            oluşturmasına ve PDF/paylaşım çıktısı üretmesine yardımcı olan bir yazılımdır.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">
            2. Yapay Zeka Çıktıları ve Mesleki Sorumluluk
          </h2>
          <p>
            Platformdaki görsel analiz ve metin oluşturma özellikleri yapay zeka modelleriyle
            taslak öneriler üretir. Üretilen mevzuat referansları, risk dereceleri, terminler ve
            düzeltici faaliyet önerileri yalnızca karar destek amaçlıdır; 6331 sayılı İş Sağlığı
            ve Güvenliği Kanunu ve ilgili yönetmelikler kapsamındaki nihai teknik inceleme,
            tespit onayı ve hukuki sorumluluk denetimi gerçekleştiren yetkili İSG uzmanına ve
            işverene aittir.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">
            3. Hesap Güvenliği ve Adil Kullanım
          </h2>
          <p>
            Kullanıcılar hesap bilgilerinin gizliliğini korumaktan ve yalnızca kendi yetkili
            oldukları sahalara ait görsel/doküman verilerini yüklemekten sorumludur. Sistem
            kararlılığını bozacak otomatik istekler, kötüye kullanım veya güvenlik ihlali
            girişimleri tespit edildiğinde erişim sınırlandırılabilir.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">4. Rapor Paylaşım Bağlantıları</h2>
          <p>
            Paylaşıma açılan raporlar süreli (varsayılan 7 gün) ve benzersiz bağlantılar
            üzerinden görüntülenir. Kullanıcı istediği anda paylaşımı kapatarak bağlantıyı
            geçersiz kılabilir. Paylaşılan raporlardaki içeriklerin üçüncü taraflarla paylaşım
            sorumluluğu kullanıcıya aittir.
          </p>
        </section>
      </main>
    </div>
  )
}
