import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Modality, Type, FunctionDeclaration } from "@google/genai";

function cosineSimilarity(vecA: number[], vecB: number[]): number {
    if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
    let dotProduct = 0.0;
    let normA = 0.0;
    let normB = 0.0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function startServer() {
    const app = express();
    const PORT = 3000;

    app.use(express.json({ limit: "50mb" }));
    app.use(express.urlencoded({ limit: "50mb", extended: true }));

    const getAiClient = (clientApiKey?: string): GoogleGenAI => {
        const apiKey = (clientApiKey || process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
        if (!apiKey) {
            throw new Error("Gemini API Key bulunamadı! Lütfen Ayarlar (Settings) menüsünden geçerli bir API Key kaydedin.");
        }

        return new GoogleGenAI({
            apiKey: apiKey,
            httpOptions: {
                headers: {
                    'User-Agent': 'aistudio-build',
                }
            }
        });
    };

    // API routes FIRST
    app.get("/api/health", (req, res) => {
        res.json({ status: "ok" });
    });

    app.post("/api/structure", async (req, res) => {
        try {
            const { rawText, apiKey } = req.body;
            if (!rawText) {
                return res.status(400).json({ error: "Lütfen temizlenecek metni gönderin." });
            }

            const ai = getAiClient(apiKey);
            const systemInstruction = `Sen profesyonel bir sesli kitap editörüsün. Görevin, sana verilen ham PDF metnini, aslına tamamen bağlı kalacak şekilde, akıcı ve kesintisiz düzyazı halinde temizlemek ve seslendirmeye hazır hale getirmektir.

Bunu yaparken aşağıdaki kurallara KESİNLİKLE uy:
1. Kesinlikle metin hakkında yorum yapma, özet ekleme, dışarıdan bilgi/açıklama ekleme veya "Bu bölümde...", "Şimdi şu kısma geçiyoruz", "Burada yazar..." gibi analiz edici ya da meta-açıklayıcı ifadeler kullanma.
2. Metni baştan sona doğrudan, eksiksiz ve kelimesi kelimesine pürüzsüzleştirerek aktar. Kullanıcı, senin sayende PDF'e bakma ihtiyacı duymadan kitabın asıl içeriğini doğrudan dinleyebilmelidir.
3. Ham PDF aktarımından kaynaklanan ve sesli okumayı bozan şu kusurların tümünü gider:
   - Satır sonlarındaki tireli kelime bölünmelerini birleştir (örnek: "geliş- " ve alt satırdaki "tirme" -> "geliştirme").
   - Paragraf ortalarında kalan sayfa numaralarını, altbilgi (footer) ve üstbilgileri (header) aradan temizle.
   - Bozuk sembolleri, lüzumsuz sütun tekrarlarını ve anlamsız satır sonu bölünmelerini gidererek uzun, akıcı paragraflar oluştur.
4. Çıktı olarak SADECE ve sadece düzeltilmiş, akıcı ve seslendirilmeye hazır asıl metni ver; başka hiçbir açıklama, sunuş veya ön söz ekleme.`;

            const response = await ai.models.generateContent({
                model: 'gemini-3.5-flash',
                contents: rawText,
                config: {
                    systemInstruction: systemInstruction,
                },
            });

            res.json({ text: response.text });
        } catch (error: any) {
            console.error("Error structuring text server-side:", error);
            res.status(500).json({ error: error.message || "Metin yapılandırılırken sunucu tarafında hata oluştu." });
        }
    });

    app.post("/api/generate-speech", async (req, res) => {
        try {
            const { text, model, voice, apiKey, chunkId } = req.body;
            if (!text) {
                return res.status(400).json({ error: "Lütfen seslendirilecek metni gönderin." });
            }

            const ai = getAiClient(apiKey);
            const ttsModelToUse = 'gemini-3.1-flash-tts-preview';

            let promptText = text;
            if (model === 'gemini-3.1-flash-tts-premium') {
                promptText = `Say in a professional, natural book narrator voice with appropriate pacing and deep pauses: ${text}`;
            } else if (model === 'gemini-3.1-flash-tts-drama') {
                promptText = `Say in an engaging, expressive, warm, and highly dramatic storytelling tone: ${text}`;
            } else {
                promptText = `Say clearly in a smooth, calm, and neutral voice: ${text}`;
            }

            const response = await ai.models.generateContent({
                model: ttsModelToUse,
                contents: [{ parts: [{ text: promptText }] }],
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: voice || 'Kore' },
                        },
                    },
                },
            });

            const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (!base64Audio) {
                console.error("Full server API Response:", JSON.stringify(response, null, 2));
                return res.status(500).json({ error: "API'den ses verisi alınamadı." });
            }

            // Parallel Marker Generation: split into sentences and generate embeddings
            const rawSentences = text.match(/[^.!?…\n]+[.!?…]?/g) || [text];
            const sentencesList = rawSentences.map((s: string) => s.trim()).filter((s: string) => s.length > 0);

            let embeddings: number[][] = [];
            try {
                if (sentencesList.length > 0) {
                    const embedRes = await ai.models.embedContent({
                        model: 'gemini-embedding-2-preview',
                        contents: sentencesList,
                    });
                    if (embedRes && embedRes.embeddings) {
                        embeddings = embedRes.embeddings.map((emb: any) => emb.values);
                    } else if (embedRes && (embedRes as any).embedding) {
                        embeddings = [(embedRes as any).embedding.values];
                    }
                }
            } catch (embedErr) {
                console.warn("Embedding generation failed, carrying on with fallback zeroed embeddings:", embedErr);
                embeddings = sentencesList.map(() => new Array(768).fill(0));
            }

            let cumulativeWords = 0;
            const WORDS_PER_SECOND = 2.33; // Approx speech rate matching TTS
            const sentenceMarkers = sentencesList.map((sentence: string, idx: number) => {
                const wordCount = sentence.split(/\s+/).length;
                const approxTimeSeconds = cumulativeWords / WORDS_PER_SECOND;
                cumulativeWords += wordCount;
                return {
                    id: `marker_${chunkId !== undefined ? chunkId : 'x'}_${idx}`,
                    text: sentence,
                    approxTimeSeconds,
                    embedding: embeddings[idx] || new Array(768).fill(0),
                    chunkId: chunkId !== undefined ? Number(chunkId) : -1,
                };
            });

            // Write chunk parallel marker file to local public directory on disk
            try {
                const fs = await import("fs/promises");
                const markersDir = path.join(process.cwd(), "public", "markers");
                await fs.mkdir(markersDir, { recursive: true });
                const markerFileName = `chunk_${chunkId !== undefined ? chunkId : 'x'}.json`;
                await fs.writeFile(
                    path.join(markersDir, markerFileName),
                    JSON.stringify(sentenceMarkers, null, 2),
                    "utf-8"
                );
                console.log(`Saved parallel marker file locally to disk: ${markerFileName}`);
            } catch (fsErr) {
                console.error("Failed to write marker file to server filesystem:", fsErr);
            }

            res.json({ 
                audio: base64Audio,
                sentences: sentenceMarkers 
            });
        } catch (error: any) {
            console.error("Error generating speech server-side:", error);
            res.status(500).json({ error: error.message || "Ses oluşturulurken sunucu tarafında hata oluştu." });
        }
    });

    app.post("/api/save-combined-markers", async (req, res) => {
        try {
            const { sentences } = req.body;
            if (!sentences || !Array.isArray(sentences)) {
                return res.status(400).json({ error: "Lütfen birleştirilmiş cümle işaretçilerini gönderin." });
            }

            const fs = await import("fs/promises");
            const markersDir = path.join(process.cwd(), "public", "markers");
            await fs.mkdir(markersDir, { recursive: true });
            await fs.writeFile(
                path.join(markersDir, "combined.json"),
                JSON.stringify(sentences, null, 2),
                "utf-8"
            );
            console.log("Saved parallel combined book marker file locally to disk: combined.json");
            res.json({ success: true });
        } catch (error: any) {
            console.error("Error saving combined markers server-side:", error);
            res.status(500).json({ error: error.message || "Birleştirilmiş işaretçiler kaydedilemedi." });
        }
    });

    app.post("/api/chat-assistant", async (req, res) => {
        try {
            const { message, history, markers, apiKey, isPlayingCombined, currentChunkIndex } = req.body;
            if (!message) {
                return res.status(400).json({ error: "Lütfen bir mesaj gönderin." });
            }

            const ai = getAiClient(apiKey);

            const activeSessionInfo = isPlayingCombined
                ? "Kullanıcı şu anda kitabın tamamını (Birleştirilmiş tek ses kaydını) kesintisiz dinlemektedir."
                : `Kullanıcı şu anda sadece Bölüm/Bölme ${Number(currentChunkIndex || 0) + 1} ses dosyasını dinlemektedir.`;

            // Extract context matching user query semantically using local cosine similarities
            let matchedContext = "";
            if (markers && Array.isArray(markers) && markers.length > 0) {
                try {
                    // Cleverly extract multiple search query formulations (removing conversational fillers/dialogue verbs)
                    const extractTurkishSearchTerms = (text: string): string[] => {
                        const terms: string[] = [text];
                        const msg = text.toLowerCase().trim();
                        
                        const fillers = [
                            "dinletmek istiyorum", "dinletir misin", "dinlemek istiyorum", 
                            "dinletebilir misin", "dinlet", "başlat", "oynat", "çal", 
                            "götür", "git", "oku", "neresinde", "neresinden", "neresi", 
                            "bölümünü", "bölümü", "kısmını", "kısmı", "yeri", "yerde", 
                            "yerden", "geçiyor", "lütfen", "istiyorum", "misin", "mısın", 
                            "seç", "söylüyor", "anlatıyor", "hakkında", "ile ilgili", 
                            "ilişkin", "konusundaki", "konusunda", "dair", "bize", "bana", 
                            "orayı", "oraya", "şuradan", "buradan", "şurayı", "burayı", 
                            "kriz teorisi", "kriz teorisinden", "bölümleri"
                        ];
                        
                        let cleaned = msg;
                        fillers.forEach(word => {
                            cleaned = cleaned.replace(new RegExp(`\\b${word}\\b`, 'gi'), ' ');
                            cleaned = cleaned.split(word).join(' ');
                        });
                        
                        cleaned = cleaned.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, " ").replace(/\s+/g, ' ').trim();
                        if (cleaned && cleaned.length > 2 && cleaned !== msg) {
                            terms.push(cleaned);
                        }
                        
                        // Extract patterns like "... krizi"
                        const krizMatch = msg.match(/(.*?)kriz/i);
                        if (krizMatch && krizMatch[1]) {
                            let val = krizMatch[1].trim() + " kriz";
                            val = val.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, " ").replace(/\s+/g, ' ').trim();
                            if (val.length > 2 && !terms.includes(val)) {
                                terms.push(val);
                            }
                        }

                        // Levinson pattern match
                        if (msg.includes("levinson")) {
                            terms.push("levinson");
                        }
                        
                        return [...new Set(terms)];
                    };

                    const extractedTerms = extractTurkishSearchTerms(message);
                    console.log("[Semantic Search Config] Extracted search queries for embeddings:", extractedTerms);

                    // Generate embeddings for all extracted clean variations in parallel in one API call
                    const queryEmbedRes = await ai.models.embedContent({
                        model: "gemini-embedding-2-preview",
                        contents: extractedTerms,
                    });

                    let queryVectors: number[][] = [];
                    if (queryEmbedRes && queryEmbedRes.embeddings) {
                        queryVectors = queryEmbedRes.embeddings.map((emb: any) => emb.values);
                    } else if (queryEmbedRes && (queryEmbedRes as any).embedding) {
                        queryVectors = [(queryEmbedRes as any).embedding.values];
                    }

                    // Turkish character mapping normalizer
                    const normalizeTurkishChar = (val: string) => {
                        return val.toLowerCase()
                            .replace(/ı/g, 'i')
                            .replace(/ş/g, 's')
                            .replace(/ğ/g, 'g')
                            .replace(/ç/g, 'c')
                            .replace(/ö/g, 'o')
                            .replace(/ü/g, 'u');
                    };

                    if (queryVectors.length > 0) {
                        const scored = markers.map((m: any) => {
                            // Semantic Similarity (Max of any query variation)
                            let semScore = 0;
                            queryVectors.forEach((qv: number[]) => {
                                const score = m.embedding ? cosineSimilarity(qv, m.embedding) : 0;
                                if (score > semScore) semScore = score;
                            });

                            // Normalizing search triggers for unmatched keyboards
                            const normMsg = normalizeTurkishChar(message);
                            const normSentence = normalizeTurkishChar(m.text);

                            let lexicalBoost = 0;

                            const trackers = [
                                "kriz", "levinson", "sandvic", "yas", "donem", 
                                "gecis", "analiz", "karakter", "daniel", "kuram"
                            ];

                            // Extract important keyword tokens from prompt
                            const cleanQueryWords = extractedTerms[extractedTerms.length - 1]
                                .split(/\s+/)
                                .filter((w: string) => w.length > 2);
                            
                            let matchCount = 0;
                            cleanQueryWords.forEach((word: string) => {
                                const normWord = normalizeTurkishChar(word);
                                if (normSentence.includes(normWord)) {
                                    matchCount++;
                                }
                            });
                            
                            const ratio = cleanQueryWords.length > 0 ? (matchCount / cleanQueryWords.length) : 0;
                            lexicalBoost += ratio * 0.4; // Strong multiplier

                            // Whole exact keyword substring match booster
                            trackers.forEach(word => {
                                if (normMsg.includes(word) && normSentence.includes(word)) {
                                    lexicalBoost += 0.5; // Significant exact-phrase boost
                                }
                            });

                            // Combine Semantic and Lexical score (Hybrid search)
                            const finalScore = semScore + lexicalBoost;
                            return { marker: m, score: finalScore };
                        });
                        
                        scored.sort((a, b) => b.score - a.score);
                        
                        // Select top 8 hybrid matched sentence markers (Lower threshold to 0.08 + lexicalBoost)
                        const topMatches = scored.slice(0, 8).filter(item => item.score > 0.08);
                        if (topMatches.length > 0) {
                            matchedContext = "Kullanıcı sorusuyla en çok eşleşen cümle ve durak işaretçileri (Zaman konumları) şunlardır. Eğer kullanıcı bu kısımlardan herhangi birini dinlemek, buralara gitmek, buralardan başlatmak veya buralardan bahsetmek istiyorsa, kesinlikle 'playFromMarker' fonksiyonunu çağırıp en uygun 'markerId' değerini vermen gerekir:\n";
                            topMatches.forEach((item, idx) => {
                                matchedContext += `${idx + 1}. Durak/Cümle: "${item.marker.text}" (Paralel Ses Konumu / Saniye: ${item.marker.approxTimeSeconds.toFixed(1)}s, Marker ID: ${item.marker.id}, Hibrit Skor: ${item.score.toFixed(3)})\n`;
                            });
                        }
                    }
                } catch (embedSearchErr) {
                    console.error("Semantic search calculation failed during chat response:", embedSearchErr);
                }
            }

            const systemInstruction = `Sen sesli kitap kullanıcısına yardımcı olan akıllı ve son derece kibar bir "Kitap Asistanı"sın.
${activeSessionInfo}

Görevin:
1. Kullanıcının kitap içeriği ile ilgili sorularını (özet, analiz, belirli kısımlar, karakterler vb.) cevaplamak.
2. Kullanıcı kitaptaki bir yeri çalmanı, dinletmeni, duraklatmanı veya bir cümleye atlamanı isterse, o kısma ait paralel saniye/durak zaman damgasını başlatmak için kesinlikle "playFromMarker" fonksiyonunu çağırmak.
3. playFromMarker fonksiyonunu çağırırken, her zaman eşleştiğin en uygun Marker ID'yi (markerId parametresine) eksiksiz iletmelisin.

ÖNEMLİ KURALLAR:
- Kesinlikle "Bölüm seçiyorum", "Bölümler arasından seçim yapıyorum" veya "Şu bölümü açıyorum" şeklinde bölüm tabanlı konuşma! Kitabın tamamı paralel durak vektörleri ve saniyeler bazında ayrıştırılmıştır.
- Kullanıcıya doğrudan aradığı cümle veya kavramı bulduğunu ve bunu ses dosyasının tam olarak hangi saniyesinden (örneğin "..." cümlesinin geçtiği 45. saniyeden veya 2. dakikadan) başlatıp dinleteceğini söyle. Saniye saniye kesin konumlara odaklan.
- Kullanıcı ekrandaki metin parçalarına kendisi tıklamak İSTEMEMEKTEDİR. Seninle konuşurken gerektiğinde metnin neresinden bahsettiğini saniyeleriyle ve paralel oluşturduğu durak embedding vektörleri sayesinde anlayıp o kısmı ses dosyasında otomatik başlatabilmeni istemektedir. Bunun için aşağıdaki eşleşen saniye ve işaretçileri (Marker ID) kullanarak function calling'i tetikle:

${matchedContext}

Kurallar:
- Sadece kitap içeriği ve dinleme kontrolüyle ilgili konuş. Kibar, cana yakın ve açıklayıcı bir Türkçe kullan.
- Eğer kullanıcı 'playFromMarker' ile bir yeri başlatmanı istiyorsa (veya dolaylı olarak orayı dinlemek istediğini belirtiyorsa), hem fonksiyon çağrısını tetikle hem de bunu yapacağını kullanıcıya Türkçe söyle.`;

            const formattedContents: any[] = [];
            if (history && Array.isArray(history)) {
                history.forEach((h: any) => {
                    formattedContents.push({
                        role: h.role === 'assistant' ? 'model' : 'user',
                        parts: [{ text: h.text }],
                    });
                });
            }
            formattedContents.push({
                role: 'user',
                parts: [{ text: message }],
            });

            const playFromMarkerFunctionDeclaration: FunctionDeclaration = {
                name: "playFromMarker",
                description: "Plays the audiobook starting from the specified sentence marker ID.",
                parameters: {
                    type: Type.OBJECT,
                    properties: {
                        markerId: {
                            type: Type.STRING,
                            description: "The unique ID of the sentence marker to start playback (e.g. 'marker_0_3').",
                        },
                        reason: {
                            type: Type.STRING,
                            description: "Explanation in Turkish explaining why this specific sentence marker was chosen.",
                        }
                    },
                    required: ["markerId", "reason"],
                },
            };

            const response = await ai.models.generateContent({
                model: 'gemini-3.5-flash',
                contents: formattedContents,
                config: {
                    systemInstruction: systemInstruction,
                    tools: [{ functionDeclarations: [playFromMarkerFunctionDeclaration] }],
                },
            });

            const textResponse = response.text || "Sorunuza şu an cevap veremiyorum.";
            const functionCalls = response.functionCalls;

            res.json({
                text: textResponse,
                functionCalls: functionCalls || null,
            });

        } catch (error: any) {
            console.error("Error in chat assistant server-side:", error);
            res.status(500).json({ error: error.message || "Asistan yanıtı oluşturulurken bir hata oluştu." });
        }
    });


    // Vite middleware for development
    if (process.env.NODE_ENV !== "production") {
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: "spa",
        });
        app.use(vite.middlewares);
    } else {
        const distPath = path.join(process.cwd(), 'dist');
        app.use(express.static(distPath));
        app.get('*', (req, res) => {
            res.sendFile(path.join(distPath, 'index.html'));
        });
    }

    app.listen(PORT, "0.0.0.0", () => {
        console.log(`Server running on port ${PORT}`);
    });
}

startServer();
