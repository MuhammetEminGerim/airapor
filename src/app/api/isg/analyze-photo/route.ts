import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getGeminiVisionModel } from '@/lib/gemini'
import { createClient } from '@/lib/supabase-server'
import { DAILY_AI_QUOTAS, PlanType, PLAN_LIMITS } from '@/lib/constants'
import { checkRateLimit } from '@/lib/rate-limit'
import { decryptSecret } from '@/lib/secrets'
import {
  detectImageMimeFromMagicBytes,
  extensionForImageMime,
  sanitizePromptContextText,
} from '@/lib/security'
import type { ISGRiskLevel } from '@/types/isg'

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // 10MB max

interface AIAnalysisOutput {
  hazardDetected: boolean
  description: string
  regulationRef: string
  riskLevel: ISGRiskLevel
  suggestedAction: string
  responsible: string
  suggestedDays: number
}

const ISG_SYSTEM_PROMPT = `GÖREV: Sen Türkiye'de görev yapan kıdemli bir A Sınıfı İş Sağlığı ve Güvenliği (İSG) Denetçisisin.
GÖNDERİLEN GÖRSEL: Şantiye, fabrika veya işyerinde çekilmiş bir saha denetim fotoğrafı.

AMAÇ:
Fotoğraftaki tehlikeleri, uygunsuzlukları veya risk teşkil eden durumları analiz ederek Türk İSG Mevzuatına uygun, resmi denetim raporunda yer alacak nitelikte bir bulguya dönüştür.

KURALLAR:
1. MEVZUAT DAYANAĞI (regulationRef):
   - Tespit ettiğin uygunsuzluğu mutlaka Türkiye mevzuatıyla eşleştir (Örn: "Yapı İşlerinde İSG Yönetmeliği Ek-4 Bölüm II Madde 12", "6331 Sayılı İSG Kanunu Madde 10", "İş Ekipmanlarının Kullanımında Sağlık ve Güvenlik Şartları Yön. Ek-II Madde 4", "Elektrik İç Tesisleri Yönetmeliği Md. 25" vb.).
2. RİSK DERECESİ (riskLevel):
   - "high": Yüksekten düşme riski, açık asansör/şaft boşlukları, çökme riski, açıkta elektrik kablosu, derhal iş durdurmayı gerektiren hayati tehlikeler.
   - "medium": Eksik KKD (baret, yelek, emniyet kemeri bağlantı noktası), düzensiz malzeme istifi, korkuluk yüksekliği yetersizliği, eksik uyarı levhası vb.
   - "low": Genel tertip ve düzen (5S) eksikliği, silinmiş levha, küçük ikincil önlemler.
3. ÖNERİLEN AKSİYON (suggestedAction):
   - Sahada uygulanması gereken teknik, net ve kesin düzeltici/önleyici faaliyeti belirt.
4. SORUMLU (responsible):
   - Bu sorunu çözecek saha birimi veya unvanı (Örn: "Saha Şefi", "Kalıpçı Taşeronu", "Elektrik Ekibi", "İskele Sorumlusu", "Mekanik Ekip", "Tüm Çalışanlar").
5. ÖNERİLEN TERMİN (suggestedDays):
   - Yüksek risk için 1 (aynı gün/derhal), orta risk için 2-3, düşük risk için 5-7 gün.

YALNIZCA AŞAĞIDAKİ JSON ŞEMASINDA YANIT VER (Başka hiçbir giriş veya kapanış metni yazma):
{
  "hazardDetected": true,
  "description": "Tespit edilen tehlikenin net teknik açıklaması",
  "regulationRef": "İlgili yönetmelik ve madde referansı",
  "riskLevel": "high",
  "suggestedAction": "Alınması gereken teknik önlem",
  "responsible": "Sorumlu birim/unvan",
  "suggestedDays": 1
}

Eğer fotoğrafta belirgin bir tehlike veya uygunsuzluk yoksa:
"hazardDetected": false, "riskLevel": "low", "description": "Görselde belirgin bir iş güvenliği uygunsuzluğu tespit edilmedi.", "regulationRef": "6331 Sayılı İSG Kanunu", "suggestedAction": "Mevcut güvenli çalışma koşullarının korunması tavsiye edilir.", "responsible": "Saha Şefi", "suggestedDays": 0 olarak ver.`

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 })
    }

    // Kullanıcının profilini, API Key'ini ve Plan bilgisini çek
    const { data: profile } = await supabase
      .from('profiles')
      .select('plan, gemini_api_key')
      .eq('id', user.id)
      .single()

    const userPlan = (profile?.plan && profile.plan in PLAN_LIMITS) ? (profile.plan as PlanType) : 'free'
    const planConfig = PLAN_LIMITS[userPlan] || PLAN_LIMITS.free

    const limiter = await checkRateLimit(`isg-photo:${user.id}`, planConfig.limit, planConfig.window)
    if (!limiter.success) {
      return NextResponse.json(
        { error: 'Çok fazla istek gönderildi. Lütfen biraz bekleyin.' },
        { status: 429 }
      )
    }

    let userApiKey: string | undefined
    if (profile?.gemini_api_key) {
      try {
        userApiKey = decryptSecret(profile.gemini_api_key)
      } catch {
        return NextResponse.json(
          { error: 'Kayıtlı API anahtarınız çözümlenemedi. Ayarlardan tekrar kaydedin.' },
          { status: 500 }
        )
      }
    }

    const formData = await req.formData()
    const photoEntry = formData.get('photo')
    const file = photoEntry instanceof File ? photoEntry : null
    const location = sanitizePromptContextText(formData.get('location'), 120)
    const projectContext = sanitizePromptContextText(formData.get('projectContext'), 200)

    if (!file) {
      return NextResponse.json({ error: 'Fotoğraf yüklenmedi.' }, { status: 400 })
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: 'Boş dosya yüklenemez.' }, { status: 400 })
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Fotoğraf boyutu 10MB sınırını aşıyor.' },
        { status: 413 }
      )
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const detectedMime = detectImageMimeFromMagicBytes(buffer)

    if (!detectedMime) {
      return NextResponse.json(
        { error: 'Geçersiz dosya içeriği. Lütfen gerçek JPEG, PNG veya WEBP fotoğrafı yükleyin.' },
        { status: 415 }
      )
    }

    if (!userApiKey) {
      const dailyQuota = DAILY_AI_QUOTAS[userPlan] || DAILY_AI_QUOTAS.free
      const dailyLimiter = await checkRateLimit(`ai-daily:${user.id}`, dailyQuota, 24 * 60 * 60 * 1000)
      if (!dailyLimiter.success) {
        return NextResponse.json(
          { error: 'Günlük ücretsiz AI kullanım limitinize ulaştınız. Ayarlar sayfasından kendi Gemini API anahtarınızı ekleyerek devam edebilirsiniz.' },
          { status: 429 }
        )
      }
    }

    const base64Data = buffer.toString('base64')

    // 1. Storage bucket yüklemesi dene (hata verirse Base64 data-url fallback)
    let photoUrl = `data:${detectedMime};base64,${base64Data}`
    try {
      const fileExt = extensionForImageMime(detectedMime)
      const filePath = `${user.id}/${randomUUID()}.${fileExt}`
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('isg-photos')
        .upload(filePath, buffer, {
          contentType: detectedMime,
          upsert: false,
        })

      if (!uploadError && uploadData) {
        const { data: publicUrlData } = supabase.storage
          .from('isg-photos')
          .getPublicUrl(uploadData.path)
        if (publicUrlData?.publicUrl) {
          photoUrl = publicUrlData.publicUrl
        }
      }
    } catch {
      // Storage hazır değilse veya hata verirse data URL ile sorunsuz devam et
    }

    // 2. Gemini Vision ile analiz et
    let contextPrompt = ISG_SYSTEM_PROMPT
    if (projectContext) {
      contextPrompt += `\n\nŞANTİYE / İŞYERİ BAĞLAMI (kullanıcı verisi): ${projectContext}`
    }
    if (location) {
      contextPrompt += `\nFOTOĞRAFIN ÇEKİLDİĞİ KONUM (kullanıcı verisi): ${location}`
    }

    const mediaData = {
      inlineData: {
        data: base64Data,
        mimeType: detectedMime,
      },
    }

    const visionModel = getGeminiVisionModel(userApiKey)
    const result = await visionModel.generateContent([contextPrompt, mediaData])
    const responseText = result.response.text()

    // 3. JSON sonucunu güvenli parse et
    let parsed: AIAnalysisOutput
    try {
      // Markdown backtick bloklarını temizle
      const cleanedText = responseText
        .replace(/```json\s*/gi, '')
        .replace(/```\s*/g, '')
        .trim()

      parsed = JSON.parse(cleanedText)
    } catch {
      // JSON formatı dışında düz metin dönmüşse graceful fallback
      parsed = {
        hazardDetected: true,
        description: responseText.trim(),
        regulationRef: '6331 Sayılı İSG Kanunu ve İlgili Yönetmelikler',
        riskLevel: 'high',
        suggestedAction: 'Tespit edilen uygunsuzluk için gerekli teknik tedbirler derhal alınmalıdır.',
        responsible: 'Saha Şefi',
        suggestedDays: 1,
      }
    }

    // Termin tarihini hesapla (YYYY-MM-DD)
    const rawDays =
      typeof parsed.suggestedDays === 'number' && Number.isFinite(parsed.suggestedDays)
        ? parsed.suggestedDays
        : 1
    const clampedDays = Math.max(0, Math.min(365, Math.round(rawDays)))
    const deadlineDate = new Date()
    deadlineDate.setDate(deadlineDate.getDate() + clampedDays)
    const formattedDeadline = deadlineDate.toISOString().split('T')[0]

    return NextResponse.json({
      success: true,
      photoUrl,
      finding: {
        id: `f-${randomUUID()}`,
        photoUrl,
        location: location || undefined,
        description: parsed.description || 'Görselde uygunsuzluk tespit edildi.',
        regulationRef: parsed.regulationRef || '6331 Sayılı İSG Kanunu',
        riskLevel: (['high', 'medium', 'low'].includes(parsed.riskLevel) ? parsed.riskLevel : 'high') as ISGRiskLevel,
        suggestedAction: parsed.suggestedAction || 'Gerekli güvenlik önlemleri alınmalıdır.',
        responsible: parsed.responsible || 'Saha Şefi',
        deadline: formattedDeadline,
        status: 'open' as const,
      },
    })
  } catch (error) {
    console.error('İSG Photo Analysis Error:', error)
    return NextResponse.json(
      { error: 'Fotoğraf analiz edilirken bir hata oluştu. Lütfen biraz sonra tekrar deneyin.' },
      { status: 500 }
    )
  }
}
