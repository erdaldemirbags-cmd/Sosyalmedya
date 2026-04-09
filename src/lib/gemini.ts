import { GoogleGenAI, Type } from "@google/genai";
import { Topic, Post, Platform } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function extractTopics(textContent: string, siteTitle: string, siteDescription: string): Promise<Topic[]> {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: `Sen dünyanın en yaratıcı ve stratejik dijital pazarlama uzmanısın. Aşağıdaki web sitesi içeriğini analiz et ve sosyal medya için 5-7 adet yüksek etkili pazarlama konusu veya teması çıkar.

    ÖNEMLİ KURALLAR:
    - Tüm yanıtlar kesinlikle TÜRKÇE olmalıdır.
    - Web sitesinin sunduğu hizmetin ÖZÜNÜ ve değer önerisini tam olarak kavra (örneğin: "Müzisyenler için şarkı analizi yapan bir platform").
    - Konular, insanların durup düşünmesini sağlayacak, duygusal ve ikna edici olmalıdır.
    - Her konu, markayı rakiplerden ayırt eden GÜÇLÜ bir açıdan ele alınmalıdır.
    - Başlıklar merak uyandırmalı, açıklamalar ise net bir fayda vaat etmelidir.

    Site Başlığı: ${siteTitle}
    Site Açıklaması: ${siteDescription}
    İçerik Özeti: ${textContent}

    Yanıtı 'id', 'title' ve 'description' içeren bir nesne dizisi olarak JSON formatında ver.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            title: { type: Type.STRING },
            description: { type: Type.STRING }
          },
          required: ["id", "title", "description"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text);
  } catch (e) {
    console.error("Failed to parse topics:", e);
    return [];
  }
}


export async function generateSocialPost(
  topic: string,
  description: string,
  platform: Platform,
  format: string,
  additionalContext?: string,
  imagePart?: { inlineData: { data: string, mimeType: string } }
): Promise<{ id: string, text: string }[]> {
  const textPart = {
    text: `Sen dünyanın en yaratıcı ve etkili sosyal medya pazarlama uzmanısın. Apple, Nike ve Red Bull gibi ikonik markaların pazarlama stratejistlerinin bilgeliğiyle hareket ediyorsun.

${platform} platformu için ${format} formatında, aşağıdaki konuya dayalı 2 adet OLAĞANÜSTÜ sosyal medya gönderisi varyasyonu oluştur.

ALTIN KURALLAR:
- Gönderiler %100 TÜRKÇE olmalı.
- Web sitesinin sunduğu hizmetin ruhunu ve mantığını (örn. bir müzik analiz sitesi ise müzisyenlere profesyonel bir sanatçı gibi hitap et) birebir yansıt.
- İlk cümle ŞAŞIRTICI, merak uyandırıcı veya duygusal bir kanca (hook) içermeli — kullanıcı kaydırmayı durdurmalı.
- Platform tonunu mükemmel kullan: Instagram'da estetik ve ilham verici, LinkedIn'de otorite ve içgörü, Twitter'da vurucu ve direkt, TikTok'ta eğlenceli ve enerjik.
- Hiçbir zaman jenerik veya şablonvari ifadeler kullanma ("Bugün sizi tanıştırıyoruz..." gibi).
- Hashtag'ler akıllıca seçilmeli, fazla değil (3-7 arası), ve içerikle organik uyum içinde olmalı.
- CTA (Call to Action) olmalı ama zoraki olmamalı — doğal bir davet gibi.
${imagePart ? "- Ekteki görseli analiz et ve metni bu görseldeki içerikle bütünleşik, görselin işaret ettiği hikayeyi tamamlayacak şekilde yaz." : ""}

Konu: ${topic}
Açıklama: ${description}
${additionalContext ? `Marka/Site Bağlamı: ${additionalContext}` : ""}

İki varyasyon yaklaşım ve ton açısından birbirinden farklı olmalı (örneğin: biri duygusal-ilham verici, diğeri veri/sonuç odaklı).

Yanıtı 'id' (variation-1, variation-2) ve 'text' içeren bir nesne dizisi olarak JSON formatında ver.`
  };

  const contents = imagePart ? { parts: [imagePart, textPart] } : textPart.text;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: contents,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            text: { type: Type.STRING }
          },
          required: ["id", "text"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text);
  } catch (e) {
    console.error("Failed to parse post variations:", e);
    return [{ id: 'v1', text: response.text }];
  }
}

export async function generateImage(
  topic: string,
  description: string,
  aspectRatio: string = "1:1",
  siteContext?: { title: string, description: string, textContent: string },
  imageContext?: string,
  referenceMode?: 'active' | 'passive'
): Promise<string | undefined> {
  console.log(`Generating image for topic: ${topic}, aspectRatio: ${aspectRatio}, mode: ${referenceMode}`);

  // Extract first 3000 chars of site content for context
  const siteContent = siteContext?.textContent?.substring(0, 3000) || '';

  const prompt = `You are a creative director creating a marketing visual for a SPECIFIC brand/website.

CRITICAL: The image you create MUST be directly and obviously related to this specific website and its real products/services. A viewer should immediately understand what brand/business this image is promoting.

=== WEBSITE INFORMATION (READ CAREFULLY) ===
Website Name: ${siteContext?.title || 'Unknown'}
Website Description: ${siteContext?.description || 'Unknown'}
Website Content (actual text from site):
${siteContent}
=== END WEBSITE INFORMATION ===

Marketing Topic: ${topic}
Topic Details: ${description}

IMAGE CONTENT RULES (MANDATORY):
1. ANALYZE the website content above. Understand what this business sells, offers, or does.
2. The image MUST show the actual products, services, or core concept of THIS specific website.
   - If it's a music site → show instruments, studio equipment, musical notes, artists performing
   - If it's an e-commerce site → show the actual product categories mentioned in the content
   - If it's a restaurant → show their cuisine style, dishes, dining atmosphere
   - If it's a tech company → show their specific technology or interface concept
   - If it's a personal brand → show a professional in that field
3. DO NOT create generic stock-photo-like images. The visual must feel like it was made specifically for THIS brand.
4. Use the brand name "${siteContext?.title || ''}" visually if appropriate.

TEXT ON IMAGE:
- Include a short headline (MAX 3-5 WORDS) in PERFECT TURKISH.
- SPELLING MUST BE 100% ACCURATE. Use Turkish characters: ç, ğ, ı, ö, ş, ü.
- DO NOT add extra letters ("burada" NOT "burarda").
- DO NOT add random text or gibberish.
- Text must be large, bold, readable with drop shadow or outline.
- The headline must directly relate to the website's actual offering.

VISUAL STYLE:
- Professional, high-quality, modern marketing visual.
- Cinematic lighting and premium color grading.
- Clean composition with clear text hierarchy.`;

  const contents: any = {
    parts: [{ text: prompt }]
  };

  if (imageContext) {
    const [mimePart, dataPart] = imageContext.split(',');
    const mimeType = mimePart.split(':')[1].split(';')[0];
    contents.parts.unshift({
      inlineData: {
        data: dataPart,
        mimeType: mimeType
      }
    });

    let referenceInstruction = "";
    if (referenceMode === 'active') {
      referenceInstruction = `STRICT REFERENCE MODE (ACTIVE): The product or person in the provided image MUST remain EXACTLY the same. Do not change their appearance, clothing, features, or details. ONLY change the background scene, lighting, and pose/position to match the new topic: "${topic}". The core subject must be a 1:1 match to the original.`;
    } else {
      referenceInstruction = `FLEXIBLE REFERENCE MODE (PASSIVE): The product or person in the provided image should be the main subject, but you have creative freedom to adapt their appearance, style, or surroundings to better fit the new topic: "${topic}". Maintain the core identity but elevate everything else for maximum marketing impact.`;
    }

    contents.parts[1].text = `REFERENCE IMAGE PROVIDED.\n${referenceInstruction}\n\n` + contents.parts[1].text;
  }

  const modelsToTry = [
    'gemini-3.1-flash-image-preview',
    'gemini-3-pro-image-preview',
    'gemini-2.5-flash-image',
  ];

  for (const modelName of modelsToTry) {
    try {
      console.log(`Attempting image generation with model: ${modelName}`);
      const response = await ai.models.generateContent({
        model: modelName,
        contents: contents,
        config: {
          responseModalities: ['IMAGE', 'TEXT'],
          imageConfig: {
            aspectRatio: aspectRatio as any,
          },
        },
      });

      if (response.candidates?.[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData) {
            console.log(`Image generated successfully with ${modelName}`);
            return `data:image/png;base64,${part.inlineData.data}`;
          }
        }
      }
      console.warn(`No image data in response from ${modelName}`);
    } catch (error: any) {
      const errorString = JSON.stringify(error).toLowerCase();
      const isPermissionError =
        errorString.includes('permission') ||
        errorString.includes('not found') ||
        error?.status === 403 ||
        error?.code === 403 ||
        error?.error?.code === 403;

      const isQuotaError =
        errorString.includes('quota') ||
        errorString.includes('exhausted') ||
        error?.status === 429 ||
        error?.code === 429 ||
        error?.error?.code === 429;

      if ((isPermissionError || isQuotaError) && modelName !== modelsToTry[modelsToTry.length - 1]) {
        const reason = isQuotaError ? "Quota Exhausted" : "Permission Denied";
        console.warn(`Model ${modelName} failed (${reason}), falling back to ${modelsToTry[modelsToTry.indexOf(modelName) + 1]}...`);
        continue;
      } else {
        console.error(`Image generation failed with ${modelName}:`, error);
      }
      break;
    }
  }

  return undefined;
}

export async function editImage(
  base64Image: string,
  prompt: string,
  region?: { x: number, y: number, width: number, height: number },
  aspectRatio: string = "1:1"
): Promise<string | undefined> {
  const [mimePart, dataPart] = base64Image.split(',');
  const mimeType = mimePart.split(':')[1].split(';')[0];

  const regionContext = region
    ? `\nFOCUS AREA: The user has selected a rectangular region starting at ${Math.round(region.x)}% from left and ${Math.round(region.y)}% from top, with a width of ${Math.round(region.width)}% and height of ${Math.round(region.height)}% of the image. Please focus the requested changes specifically within or relative to this area.`
    : '';

  const fullPrompt = `Task: Edit the provided image based on the following instructions.
            Instruction: ${prompt}
            ${regionContext}
            
            MAINTAIN CONSISTENCY: Keep the overall style, lighting, and branding of the original image. Only change what is requested.
            TURKISH TEXT RULES: If adding or changing text, it MUST be in perfect Turkish with correct characters (ç, ğ, ı, ö, ş, ü) and 100% accurate spelling. 
            STRICT CHARACTER CHECK: Verify every single letter. Do not add extra characters. Example: "burada" is correct, "burarda" is WRONG.
            
            Return the edited image.`;

  const modelsToTry = [
    'gemini-3.1-flash-image-preview',
    'gemini-3-pro-image-preview',
    'gemini-2.5-flash-image',
  ];

  for (const modelName of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                data: dataPart,
                mimeType: mimeType,
              },
            },
            {
              text: fullPrompt,
            },
          ],
        },
        config: {
          responseModalities: ['IMAGE', 'TEXT'],
          imageConfig: {
            aspectRatio: aspectRatio as any,
          },
        },
      });

      if (response.candidates?.[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData) {
            return `data:image/png;base64,${part.inlineData.data}`;
          }
        }
      }
    } catch (error: any) {
      const errorString = JSON.stringify(error).toLowerCase();
      const isQuotaError =
        errorString.includes('quota') ||
        errorString.includes('exhausted') ||
        error?.status === 429 ||
        error?.code === 429 ||
        error?.error?.code === 429;

      const isPermissionError =
        errorString.includes('permission') ||
        error?.status === 403 ||
        error?.code === 403 ||
        error?.error?.code === 403;

      if ((isQuotaError || isPermissionError) && modelName !== modelsToTry[modelsToTry.length - 1]) {
        const reason = isQuotaError ? "Quota Exhausted" : "Permission Denied";
        console.warn(`Model ${modelName} failed (${reason}), falling back to ${modelsToTry[modelsToTry.indexOf(modelName) + 1]}...`);
        continue;
      }
      console.error(`Image editing failed with ${modelName}:`, error);
    }
  }
  return undefined;
}
