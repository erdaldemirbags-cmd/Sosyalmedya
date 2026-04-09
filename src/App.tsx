import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Globe, 
  Sparkles, 
  Layout, 
  Send, 
  ChevronRight, 
  Plus, 
  Image as ImageIcon, 
  Edit3, 
  RefreshCw,
  Download,
  Check, 
  ArrowLeft,
  Loader2,
  Trash2,
  ExternalLink,
  Instagram,
  Twitter,
  Linkedin,
  Facebook,
  Smartphone,
  Download as DownloadIcon,
  MousePointer2,
  Square,
  X
} from 'lucide-react';
import { cn } from './lib/utils';
import { ScrapedData, Topic, Post, Platform, PLATFORMS, PLATFORM_FORMATS, FORMAT_ASPECT_RATIOS, FORMAT_DIMENSIONS } from './types';
import { extractTopics, generateSocialPost, generateImage, editImage } from './lib/gemini';
import axios from 'axios';

export default function App() {
  const [step, setStep] = useState<'input' | 'topics' | 'platforms' | 'results'>('input');
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [scrapedData, setScrapedData] = useState<ScrapedData | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>([]);
  const [platformFormats, setPlatformFormats] = useState<Record<string, string>>({});
  const [generatedPosts, setGeneratedPosts] = useState<Post[]>([]);
  const [variationCount, setVariationCount] = useState(1);
  const [isRegeneratingImage, setIsRegeneratingImage] = useState<Record<string, boolean>>({});
  const [editPrompt, setEditPrompt] = useState<Record<string, string>>({});
  const [selectionMode, setSelectionMode] = useState<Record<string, boolean>>({});
  const [selections, setSelections] = useState<Record<string, { x: number, y: number, width: number, height: number } | null>>({});
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  
  // Manual Input State
  const [manualTopic, setManualTopic] = useState('');
  const [manualDesc, setManualDesc] = useState('');
  const [manualImage, setManualImage] = useState<string | null>(null);
  const [manualReferenceMode, setManualReferenceMode] = useState<'active' | 'passive'>('passive');
  const [isAddingManual, setIsAddingManual] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleScrape = async () => {
    if (!url) return;
    setIsLoading(true);
    try {
      const response = await axios.post('/api/scrape', { url });
      setScrapedData(response.data);
      const extracted = await extractTopics(response.data.textContent, response.data.title, response.data.description);
      setTopics(extracted);
      setStep('topics');
    } catch (error: any) {
      console.error(error);
      const errMsg = error.response?.data?.error || error.message || String(error);
      alert('Failed to analyze website. Error: ' + errMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualAdd = () => {
    if (!manualTopic || !manualDesc) return;
    const newTopic: Topic = {
      id: `manual-${Date.now()}`,
      title: manualTopic,
      description: manualDesc,
      imageUrl: manualImage || undefined,
      referenceMode: manualImage ? manualReferenceMode : undefined
    };
    setTopics(prev => [newTopic, ...prev]);
    setSelectedTopics(prev => [...prev, newTopic.id]);
    setManualTopic('');
    setManualDesc('');
    setManualImage(null);
    setManualReferenceMode('passive');
    setIsAddingManual(false);
  };

  const handleGenerate = async () => {
    setIsLoading(true);
    try {
      const posts: Post[] = [];
      const selectedTopicObjects = topics.filter(t => selectedTopics.includes(t.id));
      
      for (const topic of selectedTopicObjects) {
        for (const platform of selectedPlatforms) {
          for (let i = 0; i < variationCount; i++) {
            const format = platformFormats[platform] || PLATFORM_FORMATS[platform][0];
            const aspectRatio = FORMAT_ASPECT_RATIOS[format] || '1:1';
            
            let imagePart: { inlineData: { data: string, mimeType: string } } | undefined;

            if (topic.imageUrl) {
              const [mimePart, dataPart] = topic.imageUrl.split(',');
              const mimeType = mimePart.split(':')[1].split(';')[0];
              imagePart = { inlineData: { data: dataPart, mimeType } };
            }

            // Generate AI creative image
            const imageUrl = await generateImage(
              topic.title,
              topic.description,
              aspectRatio,
              scrapedData ? { title: scrapedData.title, description: scrapedData.description, textContent: scrapedData.textContent } : undefined,
              topic.imageUrl,
              topic.referenceMode
            );

            // Generate post text WITH image context if available
            const variations = await generateSocialPost(
              topic.title, 
              topic.description, 
              platform, 
              format,
              `Web Sitesi: ${scrapedData?.title || ''}. Genel Açıklama: ${scrapedData?.description || ''}. Site İçeriği: ${scrapedData?.textContent?.substring(0, 2000) || ''}`,
              imagePart
            );

            const finalImageUrl = imageUrl || `https://picsum.photos/seed/${encodeURIComponent(topic.title)}-${i}/1200/1200`;

            posts.push({
              id: `${topic.id}-${platform}-${i}`,
              platform,
              format,
              variations: variations.slice(0, 1),
              imageUrl: finalImageUrl
            });
          }
        }
      }
      setGeneratedPosts(posts);
      setStep('results');
    } catch (error) {
      console.error(error);
      alert('Failed to generate posts.');
    } finally {
      setIsLoading(false);
    }
  };

  const regenerateImageForPost = async (post: Post) => {
    const topic = topics.find(t => post.id.startsWith(t.id));
    if (!topic) return;

    setIsRegeneratingImage(prev => ({ ...prev, [post.id]: true }));
    try {
      const aspectRatio = FORMAT_ASPECT_RATIOS[post.format] || '1:1';
      const selection = selections[post.id];
      
      let newImageUrl: string | undefined;

      if (selection && post.imageUrl) {
        // Use editImage for region-based editing
        newImageUrl = await editImage(
          post.imageUrl,
          editPrompt[post.id] || 'Enhance this area',
          selection,
          aspectRatio
        );
      } else {
        // Standard regeneration or sequential edit
        const adjustment = editPrompt[post.id] ? `\nADJUSTMENT REQUEST: ${editPrompt[post.id]}` : '';
        
        // Use the CURRENT post image as context if it exists, otherwise use topic image
        const contextImage = post.imageUrl || topic.imageUrl;

        newImageUrl = await generateImage(
          topic.title, 
          topic.description + adjustment, 
          aspectRatio,
          scrapedData ? { title: scrapedData.title, description: scrapedData.description, textContent: scrapedData.textContent } : undefined,
          contextImage,
          topic.referenceMode
        );
      }

      if (newImageUrl) {
        setGeneratedPosts(prev => prev.map(p => 
          p.id === post.id ? { ...p, imageUrl: newImageUrl } : p
        ));
        setEditPrompt(prev => ({ ...prev, [post.id]: '' }));
        setSelections(prev => ({ ...prev, [post.id]: null }));
        setSelectionMode(prev => ({ ...prev, [post.id]: false }));
      }
    } catch (error) {
      console.error(error);
      alert('Görsel yeniden oluşturulamadı.');
    } finally {
      setIsRegeneratingImage(prev => ({ ...prev, [post.id]: false }));
    }
  };

  const downloadImage = async (imageUrl: string, filename: string) => {
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
      // Fallback: open in new tab
      window.open(imageUrl, '_blank');
    }
  };

  const handleMouseDown = (e: React.MouseEvent, postId: string) => {
    if (!selectionMode[postId]) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setStartPos({ x, y });
    setIsDrawing(true);
    setSelections(prev => ({ ...prev, [postId]: { x, y, width: 0, height: 0 } }));
  };

  const handleMouseMove = (e: React.MouseEvent, postId: string) => {
    if (!isDrawing || !selectionMode[postId]) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const currentX = ((e.clientX - rect.left) / rect.width) * 100;
    const currentY = ((e.clientY - rect.top) / rect.height) * 100;
    
    setSelections(prev => ({
      ...prev,
      [postId]: {
        x: Math.min(startPos.x, currentX),
        y: Math.min(startPos.y, currentY),
        width: Math.abs(currentX - startPos.x),
        height: Math.abs(currentY - startPos.y)
      }
    }));
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setManualImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const updatePostText = (postId: string, variationId: string, newText: string) => {
    setGeneratedPosts(prev => prev.map(p => 
      p.id === postId 
        ? { ...p, variations: p.variations.map(v => v.id === variationId ? { ...v, text: newText } : v) } 
        : p
    ));
  };

  const downloadPost = (post: Post, variationText: string) => {
    const content = `Platform: ${post.platform}\nFormat: ${post.format}\n\n${variationText}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${post.platform}-${post.format}-post.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] font-sans selection:bg-blue-100">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl border-b border-gray-200/50">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-semibold tracking-tight">SocialPulse AI</span>
          </div>
          {step !== 'input' && (
            <button 
              onClick={() => {
                if (step === 'topics') setStep('input');
                if (step === 'platforms') setStep('topics');
                if (step === 'results') setStep('platforms');
              }}
              className="text-sm font-medium text-blue-600 hover:text-blue-700 transition-colors flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> Geri
            </button>
          )}
        </div>
      </header>

      <main className="pt-32 pb-20 px-6 max-w-3xl mx-auto">
        <AnimatePresence mode="wait">
          {step === 'input' && (
            <motion.div
              key="input"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12"
            >
              <div className="text-center space-y-4">
                <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
                  Sosyal Medya <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                    Marketing Asistanı
                  </span>
                </h1>
                <p className="text-xl text-gray-500 max-w-xl mx-auto">
                  Web sitenizi analiz edelim ve saniyeler içinde etkileyici sosyal medya içerikleri oluşturalım.
                </p>
              </div>

              <div className="bg-white p-8 rounded-[2.5rem] shadow-2xl shadow-gray-200/50 border border-gray-100 space-y-8">
                <div className="space-y-4">
                  <label className="text-sm font-semibold text-gray-400 uppercase tracking-wider ml-1">Web Sitesi Analizi</label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Globe className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
                    </div>
                    <input
                      type="url"
                      placeholder="https://example.com"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="block w-full pl-12 pr-4 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all text-lg"
                    />
                    <button
                      onClick={handleScrape}
                      disabled={isLoading || !url}
                      className="absolute right-2 top-2 bottom-2 px-6 bg-[#1D1D1F] text-white rounded-xl font-medium hover:bg-black transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
                      Analiz Et
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 'topics' && (
            <motion.div
              key="topics"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <h2 className="text-3xl font-bold tracking-tight">Konu Başlıklarını Seçin</h2>
                  <p className="text-gray-500">Web sitenizden çıkarılan en önemli konular.</p>
                </div>
                <button 
                  onClick={() => setIsAddingManual(!isAddingManual)}
                  className="p-3 bg-white rounded-2xl shadow-sm hover:shadow-md transition-all border border-gray-100 text-blue-600"
                >
                  <Plus className="w-6 h-6" />
                </button>
              </div>

              <AnimatePresence>
                {isAddingManual && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="bg-white p-6 rounded-3xl border border-blue-100 space-y-4 mb-6">
                      <h3 className="font-bold">Yeni Konu Ekle</h3>
                      <div className="grid grid-cols-1 gap-4">
                        <input
                          placeholder="Konu Başlığı"
                          value={manualTopic}
                          onChange={(e) => setManualTopic(e.target.value)}
                          className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all"
                        />
                        <textarea
                          placeholder="Konu Açıklaması"
                          value={manualDesc}
                          onChange={(e) => setManualDesc(e.target.value)}
                          rows={3}
                          className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all resize-none"
                        />
                      </div>
                      <div className="flex items-stretch gap-4">
                        <div className="flex flex-col justify-center">
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="flex items-center gap-2 px-4 py-3 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm font-medium transition-colors h-full"
                          >
                            {manualImage ? (
                              <div className="relative w-8 h-8 rounded-md overflow-hidden shrink-0 -ml-1">
                                <img src={manualImage} className="w-full h-full object-cover" />
                              </div>
                            ) : (
                              <ImageIcon className="w-5 h-5 text-gray-500" />
                            )}
                            <span className={manualImage ? "text-gray-800 font-semibold" : ""}>
                              {manualImage ? "Değiştir" : "Görsel Seç"}
                            </span>
                          </button>
                          <input type="file" ref={fileInputRef} onChange={handleImageUpload} className="hidden" accept="image/*" />
                        </div>
                        
                        <div className="flex-1 grid grid-cols-2 gap-3">
                          <button
                            onClick={() => setManualReferenceMode('active')}
                            className={cn(
                              "text-left p-3 rounded-xl border-2 transition-all flex flex-col gap-1 items-start",
                              manualReferenceMode === 'active'
                                ? "border-blue-500 bg-blue-50/50 shadow-sm"
                                : "border-gray-100 bg-white hover:border-gray-200 hover:bg-gray-50"
                            )}
                          >
                            <div className="flex items-center gap-2 w-full">
                              <div className={cn("w-3 h-3 rounded-full border-2 flex items-center justify-center shrink-0", manualReferenceMode === 'active' ? "border-blue-600 bg-blue-600" : "border-gray-300")}>
                                {manualReferenceMode === 'active' && <div className="w-1 h-1 bg-white rounded-full" />}
                              </div>
                              <span className={cn(
                                "text-sm font-bold uppercase tracking-wide",
                                manualReferenceMode === 'active' ? "text-blue-700" : "text-gray-600"
                              )}>Referans Aktif</span>
                            </div>
                            <span className="text-[10.5px] text-gray-500 leading-snug mt-0.5 ml-5">
                              Yüklenen görseldeki ürün veya kişi <b>birebir korunur</b>, konuya uygun profesyonel görsel ve metin üretilir.
                            </span>
                          </button>

                          <button
                            onClick={() => setManualReferenceMode('passive')}
                            className={cn(
                              "text-left p-3 rounded-xl border-2 transition-all flex flex-col gap-1 items-start",
                              manualReferenceMode === 'passive'
                                ? "border-blue-500 bg-blue-50/50 shadow-sm"
                                : "border-gray-100 bg-white hover:border-gray-200 hover:bg-gray-50"
                            )}
                          >
                            <div className="flex items-center gap-2 w-full">
                              <div className={cn("w-3 h-3 rounded-full border-2 flex items-center justify-center shrink-0", manualReferenceMode === 'passive' ? "border-blue-600 bg-blue-600" : "border-gray-300")}>
                                {manualReferenceMode === 'passive' && <div className="w-1 h-1 bg-white rounded-full" />}
                              </div>
                              <span className={cn(
                                "text-sm font-bold uppercase tracking-wide",
                                manualReferenceMode === 'passive' ? "text-blue-700" : "text-gray-600"
                              )}>Referans Pasif</span>
                            </div>
                            <span className="text-[10.5px] text-gray-500 leading-snug mt-0.5 ml-5">
                              Yüklenen görsel referans alınır ancak <b>hayal gücü</b> kullanılarak yaratıcı değişiklikler yapılır.
                            </span>
                          </button>
                        </div>
                        
                        <div className="flex flex-col justify-center">
                          <button
                            onClick={handleManualAdd}
                            disabled={!manualTopic || !manualDesc}
                            className="px-8 py-3 h-full bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-all disabled:opacity-50"
                          >
                            Ekle
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid gap-4">
                {topics.map((topic) => (
                  <button
                    key={topic.id}
                    onClick={() => {
                      setSelectedTopics(prev => 
                        prev.includes(topic.id) 
                          ? prev.filter(id => id !== topic.id) 
                          : [...prev, topic.id]
                      );
                    }}
                    className={cn(
                      "text-left p-6 rounded-3xl border-2 transition-all duration-300 group",
                      selectedTopics.includes(topic.id)
                        ? "border-blue-500 bg-blue-50/50 shadow-lg shadow-blue-500/5"
                        : "border-white bg-white hover:border-gray-200 shadow-sm"
                    )}
                  >
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <h3 className="font-bold text-lg">{topic.title}</h3>
                        <p className="text-gray-500 text-sm leading-relaxed">{topic.description}</p>
                      </div>
                      <div className={cn(
                        "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors",
                        selectedTopics.includes(topic.id) ? "bg-blue-500 border-blue-500" : "border-gray-200"
                      )}>
                        {selectedTopics.includes(topic.id) && <Check className="w-4 h-4 text-white" />}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <button
                onClick={() => setStep('platforms')}
                disabled={selectedTopics.length === 0}
                className="w-full py-4 bg-[#1D1D1F] text-white rounded-2xl font-semibold hover:bg-black transition-all shadow-xl disabled:opacity-50"
              >
                Devam Et ({selectedTopics.length} Seçildi)
              </button>
            </motion.div>
          )}

          {step === 'platforms' && (
            <motion.div
              key="platforms"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tight">Platformları Belirleyin</h2>
                <p className="text-gray-500">İçeriğin hangi platformlar için optimize edilmesini istersiniz?</p>
              </div>

              <div className="grid grid-cols-1 gap-6">
                {selectedPlatforms.map((platform) => (
                  <div key={platform} className="bg-white p-6 rounded-3xl border border-gray-100 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center text-gray-600">
                        {platform === 'Instagram' && <Instagram className="w-5 h-5" />}
                        {platform === 'Twitter' && <Twitter className="w-5 h-5" />}
                        {platform === 'LinkedIn' && <Linkedin className="w-5 h-5" />}
                        {platform === 'Facebook' && <Facebook className="w-5 h-5" />}
                        {platform === 'TikTok' && <Smartphone className="w-5 h-5" />}
                      </div>
                      <span className="font-bold">{platform}</span>
                    </div>
                    
                    <div className="grid grid-cols-1 gap-2">
                      {PLATFORM_FORMATS[platform].map((format) => (
                        <button
                          key={format}
                          onClick={() => setPlatformFormats(prev => ({ ...prev, [platform]: format }))}
                          className={cn(
                            "py-3 px-4 rounded-xl text-xs font-semibold transition-all border-2 flex items-center justify-between",
                            (platformFormats[platform] || PLATFORM_FORMATS[platform][0]) === format
                              ? "border-blue-500 bg-blue-50 text-blue-600"
                              : "border-gray-50 bg-gray-50 text-gray-500 hover:border-gray-200"
                          )}
                        >
                          <span>{format}</span>
                          <span className="text-[10px] opacity-60">{FORMAT_DIMENSIONS[format]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-4">
                {PLATFORMS.filter(p => !selectedPlatforms.includes(p)).map((platform) => (
                  <button
                    key={platform}
                    onClick={() => {
                      setSelectedPlatforms(prev => [...prev, platform]);
                    }}
                    className="flex items-center gap-3 p-4 rounded-2xl border-2 border-dashed border-gray-200 hover:border-blue-300 transition-all text-gray-400 hover:text-blue-500"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="font-semibold text-sm">{platform} Ekle</span>
                  </button>
                ))}
              </div>

              <div className="bg-white p-6 rounded-3xl border border-gray-100 space-y-6">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <h4 className="font-semibold">Üretilecek İçerik Sayısı</h4>
                    <p className="text-xs text-gray-500">Her konu için kaç farklı görsel ve metin üretilsin?</p>
                  </div>
                  <div className="flex items-center gap-2 bg-gray-50 p-1 rounded-xl border border-gray-100">
                    {[1, 2, 3].map((num) => (
                      <button
                        key={num}
                        onClick={() => setVariationCount(num)}
                        className={cn(
                          "w-10 h-10 rounded-lg text-sm font-bold transition-all",
                          variationCount === num
                            ? "bg-white text-blue-600 shadow-sm"
                            : "text-gray-400 hover:text-gray-600"
                        )}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-50">
                  <p className="text-xs text-blue-600 font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> AI görselleri profesyonel pazarlama mantığıyla otomatik oluşturacak.
                  </p>
                </div>
              </div>


              <button
                onClick={handleGenerate}
                disabled={selectedPlatforms.length === 0 || isLoading}
                className="w-full py-4 bg-blue-600 text-white rounded-2xl font-semibold hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
                Postları Oluştur
              </button>
            </motion.div>
          )}

          {step === 'results' && (
            <motion.div
              key="results"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-8"
            >
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <h2 className="text-3xl font-bold tracking-tight">İçerikler Hazır!</h2>
                  <p className="text-gray-500">Oluşturulan postları inceleyin ve düzenleyin.</p>
                </div>
                <button 
                  onClick={() => setStep('input')}
                  className="p-3 bg-white rounded-2xl shadow-sm hover:shadow-md transition-all border border-gray-100"
                >
                  <Plus className="w-6 h-6 text-blue-600" />
                </button>
              </div>

              <div className="space-y-8">
                {generatedPosts.map((post) => (
                  <motion.div
                    key={post.id}
                    layout
                    className="bg-white rounded-[2rem] overflow-hidden shadow-xl shadow-gray-200/50 border border-gray-100"
                  >
                    <div className="p-4 border-b border-gray-50 flex items-center justify-between bg-gray-50/50">
                      <div className="flex items-center gap-2">
                        <div className="p-2 bg-white rounded-lg shadow-sm">
                          {post.platform === 'Instagram' && <Instagram className="w-4 h-4 text-pink-600" />}
                          {post.platform === 'Twitter' && <Twitter className="w-4 h-4 text-blue-400" />}
                          {post.platform === 'LinkedIn' && <Linkedin className="w-4 h-4 text-blue-700" />}
                          {post.platform === 'Facebook' && <Facebook className="w-4 h-4 text-blue-600" />}
                          {post.platform === 'TikTok' && <Smartphone className="w-4 h-4 text-black" />}
                        </div>
                        <div className="flex flex-col">
                          <span className="font-bold text-sm leading-tight">{post.platform}</span>
                          <span className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">
                            {post.format} • {FORMAT_ASPECT_RATIOS[post.format] || '1:1'}
                          </span>
                        </div>
                      </div>
                      <button className="text-gray-400 hover:text-red-500 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-6 space-y-6">
                      {post.imageUrl && (
                        <div className="space-y-4">
                          <div 
                            className={cn(
                              "relative group rounded-2xl overflow-hidden bg-gray-100 shadow-inner select-none",
                              selectionMode[post.id] ? "cursor-crosshair" : "cursor-default"
                            )}
                            style={{ 
                              aspectRatio: (FORMAT_ASPECT_RATIOS[post.format] || '1:1').replace(':', '/') 
                            }}
                            onMouseDown={(e) => handleMouseDown(e, post.id)}
                            onMouseMove={(e) => handleMouseMove(e, post.id)}
                            onMouseUp={handleMouseUp}
                            onMouseLeave={handleMouseUp}
                          >
                            <img 
                              src={post.imageUrl} 
                              className="w-full h-full object-cover pointer-events-none" 
                              alt="Post Content"
                            />
                            
                            {/* Selection Overlay */}
                            {selections[post.id] && (
                              <div 
                                className="absolute border-2 border-blue-500 bg-blue-500/20 shadow-[0_0_0_9999px_rgba(0,0,0,0.3)] pointer-events-none"
                                style={{
                                  left: `${selections[post.id]!.x}%`,
                                  top: `${selections[post.id]!.y}%`,
                                  width: `${selections[post.id]!.width}%`,
                                  height: `${selections[post.id]!.height}%`
                                }}
                              />
                            )}

                            {isRegeneratingImage[post.id] && (
                              <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-10">
                                <Loader2 className="w-8 h-8 text-white animate-spin" />
                              </div>
                            )}
                            <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-20">
                              <button 
                                onClick={() => setSelectionMode(prev => ({ ...prev, [post.id]: !prev[post.id] }))}
                                className={cn(
                                  "p-2 backdrop-blur rounded-lg shadow-lg transition-colors",
                                  selectionMode[post.id] 
                                    ? "bg-blue-600 text-white" 
                                    : "bg-white/90 text-gray-700 hover:bg-white"
                                )}
                                title={selectionMode[post.id] ? "Seçimi Kapat" : "Bölge Seç"}
                              >
                                <MousePointer2 className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={() => downloadImage(post.imageUrl!, `${post.platform}-${post.format}.png`)}
                                className="p-2 bg-white/90 backdrop-blur rounded-lg shadow-lg hover:bg-white transition-colors text-gray-700"
                                title="Görseli İndir"
                              >
                                <DownloadIcon className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-col gap-3 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                                  {selections[post.id] ? "Bölge Düzenleme" : "Görseli Düzenle"}
                                </span>
                                {selections[post.id] && (
                                  <button 
                                    onClick={() => setSelections(prev => ({ ...prev, [post.id]: null }))}
                                    className="text-[10px] text-red-500 font-bold hover:underline"
                                  >
                                    Seçimi Temizle
                                  </button>
                                )}
                              </div>
                              <button 
                                onClick={() => regenerateImageForPost(post)}
                                disabled={isRegeneratingImage[post.id]}
                                className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 disabled:opacity-50"
                              >
                                <RefreshCw className={cn("w-3.5 h-3.5", isRegeneratingImage[post.id] && "animate-spin")} />
                                {selections[post.id] ? "Bölgeyi Yenile" : "Yeniden Oluştur"}
                              </button>
                            </div>
                            <div className="flex gap-2">
                              <input 
                                placeholder={selections[post.id] ? "Seçili alanda ne değişsin? (Örn: Logoyu büyüt)" : "Örn: Daha karanlık yap, metni değiştir..."}
                                value={editPrompt[post.id] || ''}
                                onChange={(e) => setEditPrompt(prev => ({ ...prev, [post.id]: e.target.value }))}
                                className="flex-1 text-xs p-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="space-y-6">
                        {post.variations.map((variation, idx) => (
                          <div key={variation.id} className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">Seçenek {idx + 1}</span>
                              <div className="flex items-center gap-2">
                                <button 
                                  onClick={() => {
                                    navigator.clipboard.writeText(variation.text);
                                    alert('Kopyalandı!');
                                  }}
                                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-400 hover:text-blue-600"
                                >
                                  <Send className="w-4 h-4" />
                                </button>
                                <button 
                                  onClick={() => downloadPost(post, variation.text)}
                                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-400 hover:text-blue-600"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                            <textarea
                              value={variation.text}
                              onChange={(e) => updatePostText(post.id, variation.id, e.target.value)}
                              rows={4}
                              className="w-full p-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all resize-none text-sm leading-relaxed"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Info */}
      <footer className="py-10 text-center text-gray-400 text-sm">
        <p>© 2026 SocialPulse AI. Tüm hakları saklıdır.</p>
      </footer>
    </div>
  );
}
