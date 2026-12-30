import Link from 'next/link'
import { ArrowLeft, HardHat } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const metadata = {
  title: 'Gizlilik Politikası | İSG Saha Asistanı',
}

export default function PrivacyPage() {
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
            Veri Koruma ve Gizlilik
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Gizlilik Politikası</h1>
          <p className="text-sm text-[#405344]">Son güncelleme: Kasım 2026</p>
        </div>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">1. İşlenen Veriler</h2>
          <p>
            Hesap oluşturduğunuzda e-posta adresiniz, ad-soyad bilginiz, firma/OSGB unvanı ve
            belge numarası gibi profil bilgileriniz ile oluşturduğunuz İSG saha denetim
            raporları ve yüklediğiniz bulgu görselleri yalnızca size hizmet sunmak amacıyla
            saklanır.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">2. Verilerin İşlenme Amaçları</h2>
          <p>
            Yüklediğiniz saha fotoğrafları, denetim notları ve firma logoları yalnızca İSG
            denetim raporlarınızı oluşturmak, arşivlemek ve PDF/bağlantı çıktısı üretmek için
            kullanılır. Kullanıcıların özel verileri reklam veya profil çıkarımı amacıyla
            üçüncü taraflara satılmaz.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">3. Üçüncü Taraf Altyapı Sağlayıcıları</h2>
          <p>
            Kimlik doğrulama ve veritabanı/depolama işlemleri için Supabase altyapısı; fotoğraf
            ve metin analizi isteklerinde ise Google Gemini API kullanılmaktadır. Ayarlar
            ekranından kendi Gemini API anahtarınızı tanımladığınızda anahtarınız sunucu
            tarafında AES-256-GCM ile şifrelenerek saklanır.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-[#344339]">
          <h2 className="text-lg font-semibold text-[#27352c]">4. Erişim Kontrolü ve Saklama</h2>
          <p>
            Raporlarınız varsayılan olarak yalnızca oturum açmış hesabınıza özeldir (Row Level
            Security). Harici paylaşım yalnızca kullanıcı tarafından açıkça etkinleştirildiğinde,
            tahmin edilemeyen ve süresi dolan bağlantılar üzerinden sağlanır. İstediğiniz zaman
            raporlarınızı veya özel API anahtarınızı sistemden silebilirsiniz.
          </p>
        </section>
      </main>
    </div>
  )
}
