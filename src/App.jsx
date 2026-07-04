import React, { useState, useRef, useEffect, useCallback } from 'react';
import { UploadCloud, Download, Image as ImageIcon, FileWarning, ArrowRight, Settings2, Trash2, Cpu, Globe } from 'lucide-react';

const formatSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// Dictionary for Internationalization (i18n)
const translations = {
  zh: {
    title: "線上照片壓縮器",
    subtitle: "在您的瀏覽器中安全地壓縮圖片，檔案不會上傳到任何伺服器。支援 JPEG, PNG, WebP。",
    dropTitle: "點擊或拖曳圖片至此處",
    dropDesc: "支援格式：JPG, PNG, WebP",
    selectBtn: "選擇檔案",
    quality: "壓縮品質",
    lowQ: "體積小 (低畫質)",
    highQ: "體積大 (高畫質)",
    clearBtn: "清除",
    processing: "處理中...",
    downloadBtn: "下載圖片",
    originalSize: "原圖大小:",
    compressedSize: "壓縮後:",
    saved: "節省",
    originalPreview: "原始圖片",
    compressedPreview: "壓縮預覽",
    mlTitle: "本地機器學習 (圖片標籤辨識)",
    mlDesc: "使用 TensorFlow.js 完全在您的瀏覽器端進行影像辨識，不耗費 Token、不上傳資料。",
    mlLoading: "模型載入與分析中...",
    mlBtn: "🧠 產生圖片標籤",
    mlResults: "辨識結果 (標籤與信心指數)：",
    footerText: "所有處理皆在您的瀏覽器端完成，保護您的隱私安全。",
    errInvalidFile: "請上傳有效的圖片檔案 (JPEG, PNG, WebP)。",
    errCompress: "壓縮圖片時發生錯誤。",
    errReadImg: "無法讀取圖片。",
    errMlLoad: "圖片載入失敗，無法進行分析",
    errMlAnalyze: "模型載入或分析失敗，請檢查網路連線或稍後再試。"
  },
  en: {
    title: "Online Image Compressor",
    subtitle: "Compress images securely in your browser. Files are not uploaded to any server. Supports JPEG, PNG, WebP.",
    dropTitle: "Click or drag images here",
    dropDesc: "Supported formats: JPG, PNG, WebP",
    selectBtn: "Select File",
    quality: "Compression Quality",
    lowQ: "Small Size (Low Quality)",
    highQ: "Large Size (High Quality)",
    clearBtn: "Clear",
    processing: "Processing...",
    downloadBtn: "Download Image",
    originalSize: "Original Size:",
    compressedSize: "Compressed Size:",
    saved: "Saved",
    originalPreview: "Original Image",
    compressedPreview: "Compressed Preview",
    mlTitle: "Local Machine Learning (Image Tagging)",
    mlDesc: "Uses TensorFlow.js for in-browser image recognition. No tokens spent, no data uploaded.",
    mlLoading: "Loading model & analyzing...",
    mlBtn: "🧠 Generate Image Tags",
    mlResults: "Recognition Results (Tags & Confidence):",
    footerText: "All processing is done in your browser, protecting your privacy.",
    errInvalidFile: "Please upload a valid image file (JPEG, PNG, WebP).",
    errCompress: "An error occurred while compressing the image.",
    errReadImg: "Unable to read the image.",
    errMlLoad: "Image failed to load, cannot analyze.",
    errMlAnalyze: "Model loading or analysis failed. Please check your connection or try again later."
  }
};

export default function ImageCompressor() {
  // Language State
  const [lang, setLang] = useState('zh');
  const t = translations[lang];

  const [file, setFile] = useState(null);
  const [originalUrl, setOriginalUrl] = useState('');
  const [compressedUrl, setCompressedUrl] = useState('');
  const [originalSize, setOriginalSize] = useState(0);
  const [compressedSize, setCompressedSize] = useState(0);
  const [quality, setQuality] = useState(0.8);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorKey, setErrorKey] = useState('');
  const fileInputRef = useRef(null);
  const [compressedBlob, setCompressedBlob] = useState(null);
  
  // ML-related state variables
  const [mlResults, setMlResults] = useState([]);
  const [isMlLoading, setIsMlLoading] = useState(false);
  const [mlErrorKey, setMlErrorKey] = useState('');

  // --- 新增：記憶體管理最高標準 (元件卸載時的清理機制) ---
  // 使用 useRef 來隨時追蹤最新的 URL 狀態，避免 useEffect cleanup 遇到閉包陷阱 (Stale Closures)
  const currentUrls = useRef({ original: '', compressed: '' });
  
  useEffect(() => {
    currentUrls.current = { original: originalUrl, compressed: compressedUrl };
  }, [originalUrl, compressedUrl]);

  useEffect(() => {
    return () => {
      // 當元件被徹底卸載 (Unmount) 時，執行最終的垃圾回收
      if (currentUrls.current.original) {
        URL.revokeObjectURL(currentUrls.current.original);
      }
      if (currentUrls.current.compressed) {
        URL.revokeObjectURL(currentUrls.current.compressed);
      }
    };
  }, []);
  // ----------------------------------------------------

  // Helper function for dynamic script injection
  const loadScript = (src) => {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  };

  // Executes local machine learning analysis (TensorFlow.js + MobileNet)
  const runLocalML = async () => {
    if (!compressedUrl && !originalUrl) return;

    setIsMlLoading(true);
    setMlErrorKey('');
    setMlResults([]);

    try {
      // Inject required TensorFlow.js and MobileNet dependencies
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs');
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet');

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = compressedUrl || originalUrl;

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error('errMlLoad'));
      });

      // Initialize model and execute classification
      // Note: Initial load requires downloading model weights (~few MBs), which are subsequently cached in the browser
      const model = await window.mobilenet.load();
      const predictions = await model.classify(img);

      setMlResults(predictions);
    } catch (err) {
      setMlErrorKey(err.message === 'errMlLoad' ? 'errMlLoad' : 'errMlAnalyze');
    } finally {
      setIsMlLoading(false);
    }
  };

  const processImage = useCallback((imageFile, compressionQuality) => {
    setIsCompressing(true);
    setErrorKey('');

    if (!imageFile.type.startsWith('image/')) {
      setErrorKey('errInvalidFile');
      setIsCompressing(false);
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(imageFile);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // --- 修改點 2: 設定 Canvas 安全閾值與等比例縮小 ---
        const MAX_DIMENSION = 4096;
        let width = img.width;
        let height = img.height;

        if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
          const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        
        canvas.width = width;
        canvas.height = height;

        // --- 修改點 3: 處理透明背景，在畫圖前填滿白色 ---
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Fallback PNG to JPEG to allow for lossy compression via Canvas API
        let outputType = imageFile.type;
        if (outputType === 'image/png') {
            outputType = 'image/jpeg';
        }

        canvas.toBlob(
          (blob) => {
            if (blob) {
              // --- 修改點 1a: 清除舊的壓縮 URL 避免調整品質時發生記憶體洩漏 ---
              setCompressedUrl((prevUrl) => {
                if (prevUrl) URL.revokeObjectURL(prevUrl);
                return URL.createObjectURL(blob);
              });
              setCompressedSize(blob.size);
              setCompressedBlob(blob);
            } else {
              setErrorKey('errCompress');
            }
            setIsCompressing(false);
          },
          outputType,
          compressionQuality
        );
      };
      img.onerror = () => {
        setErrorKey('errReadImg');
        setIsCompressing(false);
      };
    };
  }, []);

  useEffect(() => {
    if (file) {
      processImage(file, quality);
    }
  }, [file, quality, processImage]);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setMlResults([]);
      setMlErrorKey('');
      setFile(selectedFile);
      setOriginalSize(selectedFile.size);
      
      // --- 修改點 1b: 覆寫前清除舊 URL ---
      if (originalUrl) URL.revokeObjectURL(originalUrl);
      if (compressedUrl) URL.revokeObjectURL(compressedUrl);

      const url = URL.createObjectURL(selectedFile);
      setOriginalUrl(url);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      setMlResults([]);
      setMlErrorKey('');
      setFile(droppedFile);
      setOriginalSize(droppedFile.size);

      // --- 修改點 1c: 覆寫前清除舊 URL ---
      if (originalUrl) URL.revokeObjectURL(originalUrl);
      if (compressedUrl) URL.revokeObjectURL(compressedUrl);

      const url = URL.createObjectURL(droppedFile);
      setOriginalUrl(url);
    }
  };

  const downloadImage = () => {
    if (compressedUrl && file) {
      const link = document.createElement('a');
      link.href = compressedUrl;
      // Resolve correct file extension for the downloaded artifact
      const extension = file.type === 'image/png' ? 'jpg' : file.name.split('.').pop();
      const newFileName = file.name.replace(/\.[^/.]+$/, "") + `_compressed.${extension}`;
      link.download = newFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const resetAll = () => {
    // --- 修改點 1d: Reset 時清除 URL ---
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (compressedUrl) URL.revokeObjectURL(compressedUrl);

    setFile(null);
    setOriginalUrl('');
    setCompressedUrl('');
    setOriginalSize(0);
    setCompressedSize(0);
    setQuality(0.8);
    setErrorKey('');
    setCompressedBlob(null);
    setMlResults([]);
    setMlErrorKey('');
    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };

  const calculateSavings = () => {
    if (originalSize === 0 || compressedSize === 0) return 0;
    const savings = ((originalSize - compressedSize) / originalSize) * 100;
    return savings > 0 ? savings.toFixed(1) : 0;
  };

  const toggleLanguage = () => {
    setLang(prevLang => prevLang === 'zh' ? 'en' : 'zh');
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6 font-sans text-gray-800 flex flex-col items-center">
      
      {/* Top Bar with Language Toggle */}
      <div className="max-w-5xl w-full flex justify-end mb-4">
        <button 
          onClick={toggleLanguage}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-full shadow-sm text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors"
        >
          <Globe className="w-4 h-4" />
          {lang === 'zh' ? 'English' : '中文'}
        </button>
      </div>

      {/* Header Section */}
      <div className="text-center mb-8 max-w-2xl w-full">
        <h1 className="text-3xl font-bold text-gray-900 flex items-center justify-center gap-3 mb-2">
          <ImageIcon className="w-8 h-8 text-blue-500" />
          {t.title}
        </h1>
        <p className="text-gray-500">
          {t.subtitle}
        </p>
      </div>

      <div className="max-w-5xl w-full bg-white rounded-2xl shadow-xl overflow-hidden">
        
        {!file ? (
          /* Upload Area */
          <div className="p-12">
            <div 
              className={`border-4 border-dashed rounded-xl flex flex-col items-center justify-center p-16 transition-colors duration-200 ease-in-out cursor-pointer
                ${isDragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50 hover:bg-gray-100 hover:border-gray-400'}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current.click()}
            >
              <UploadCloud className={`w-20 h-20 mb-4 ${isDragging ? 'text-blue-500' : 'text-gray-400'}`} />
              <h3 className="text-xl font-semibold mb-2">{t.dropTitle}</h3>
              <p className="text-gray-500 text-sm">{t.dropDesc}</p>
              
              <input 
                type="file" 
                className="hidden" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/jpeg, image/png, image/webp"
              />
              
              <button className="mt-6 px-6 py-2 bg-blue-600 text-white rounded-full font-medium hover:bg-blue-700 transition">
                {t.selectBtn}
              </button>
            </div>
            
            {errorKey && (
              <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-lg flex items-center gap-2">
                <FileWarning className="w-5 h-5" />
                {t[errorKey] || errorKey}
              </div>
            )}
          </div>
        ) : (
          /* Editor & Preview Area */
          <div className="flex flex-col">
            
            {/* Control Panel */}
            <div className="bg-gray-100 p-4 border-b border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4 w-full sm:w-auto flex-1">
                <Settings2 className="w-5 h-5 text-gray-500 hidden sm:block" />
                <div className="flex-1 w-full">
                  <div className="flex justify-between text-sm font-medium mb-1">
                    <span>{t.quality}</span>
                    <span>{Math.round(quality * 100)}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.1" 
                    max="1" 
                    step="0.05" 
                    value={quality} 
                    onChange={(e) => setQuality(parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-300 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>{t.lowQ}</span>
                    <span>{t.highQ}</span>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button 
                  onClick={resetAll}
                  className="px-4 py-2 text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 transition w-full sm:w-auto justify-center"
                >
                  <Trash2 className="w-4 h-4" /> {t.clearBtn}
                </button>
                <button 
                  onClick={downloadImage}
                  disabled={isCompressing || !compressedUrl}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto justify-center font-medium shadow-sm"
                >
                  <Download className="w-4 h-4" /> 
                  {isCompressing ? t.processing : t.downloadBtn}
                </button>
              </div>
            </div>

            {/* Compression Stats */}
            <div className="bg-blue-50 p-4 flex justify-center items-center gap-8 text-sm font-medium border-b border-blue-100">
                <div className="text-gray-600">{t.originalSize} <span className="text-gray-900">{formatSize(originalSize)}</span></div>
                <ArrowRight className="w-4 h-4 text-blue-400" />
                <div className="text-blue-700">{t.compressedSize} <span className="font-bold text-blue-900">{formatSize(compressedSize)}</span></div>
                <div className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs font-bold ml-4">
                  {t.saved} {calculateSavings()}%
                </div>
            </div>

            {/* Comparison View */}
            <div className="flex flex-col md:flex-row p-6 gap-6 bg-gray-50">
              
              {/* Original Preview */}
              <div className="flex-1 bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col">
                <h3 className="font-semibold text-gray-700 mb-3 flex justify-between">
                  <span>{t.originalPreview}</span>
                </h3>
                <div className="flex-1 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center relative min-h-[300px]">
                  {originalUrl && (
                    <img 
                      src={originalUrl} 
                      alt="Original" 
                      className="max-w-full max-h-[500px] object-contain"
                    />
                  )}
                </div>
              </div>

              {/* Compressed Preview */}
              <div className="flex-1 bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col">
                <h3 className="font-semibold text-blue-700 mb-3 flex justify-between">
                  <span>{t.compressedPreview}</span>
                </h3>
                <div className="flex-1 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center relative min-h-[300px]">
                  {isCompressing ? (
                    <div className="flex flex-col items-center text-gray-500">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-2"></div>
                      {t.processing}
                    </div>
                  ) : compressedUrl ? (
                    <img 
                      src={compressedUrl} 
                      alt="Compressed preview" 
                      className="max-w-full max-h-[500px] object-contain"
                    />
                  ) : null}
                </div>
              </div>

            </div>

            {/* Local ML Recognition Block */}
            <div className="p-6 bg-white border-t border-gray-100">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-4">
                <div>
                  <h3 className="font-semibold text-gray-800 flex items-center gap-2 text-lg">
                    <Cpu className="w-5 h-5 text-emerald-600" />
                    {t.mlTitle}
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {t.mlDesc}
                  </p>
                </div>
                <button
                  onClick={runLocalML}
                  disabled={isMlLoading || (!compressedUrl && !originalUrl)}
                  className="px-5 py-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-sm font-semibold transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm w-full sm:w-auto justify-center"
                >
                  {isMlLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-emerald-600"></div>
                      {t.mlLoading}
                    </>
                  ) : (
                    <>{t.mlBtn}</>
                  )}
                </button>
              </div>

              {mlErrorKey && (
                <div className="p-3 mb-4 bg-red-50 text-red-600 rounded-lg text-sm flex items-center gap-2">
                   <FileWarning className="w-4 h-4" /> {t[mlErrorKey] || mlErrorKey}
                </div>
              )}

              {mlResults.length > 0 && (
                <div className="p-5 bg-emerald-50 rounded-xl border border-emerald-100 shadow-inner">
                  <p className="text-sm text-gray-700 mb-3 font-medium">{t.mlResults}</p>
                  <div className="flex flex-wrap gap-2">
                    {/* Note: MobileNet tags are in English by default. We display them as is. */}
                    {mlResults.map((result, index) => (
                      <div key={index} className="bg-white px-3 py-2 rounded-lg border border-emerald-200 shadow-sm flex items-center gap-2 text-sm">
                        <span className="font-semibold text-gray-800 capitalize">{result.className.split(',')[0]}</span>
                        <span className="text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded text-xs font-bold">
                          {Math.round(result.probability * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

          </div>
        )}
      </div>
      
      <div className="mt-8 text-center text-gray-400 text-sm">
        <p>{t.footerText}</p>
      </div>
    </div>
  );
}