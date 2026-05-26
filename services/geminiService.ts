export const getApiKey = (): string => {
    const customKey = localStorage.getItem("USER_GEMINI_API_KEY");
    if (customKey && customKey.trim()) {
        return customKey.trim();
    }
    return "";
};

export const setApiKey = (key: string) => {
    if (key && key.trim()) {
        localStorage.setItem("USER_GEMINI_API_KEY", key.trim());
    } else {
        localStorage.removeItem("USER_GEMINI_API_KEY");
    }
};

export const clearApiKey = () => {
    localStorage.removeItem("USER_GEMINI_API_KEY");
};

export const hasCustomApiKey = (): boolean => {
    return !!localStorage.getItem("USER_GEMINI_API_KEY");
};

export const getTtsModel = (): string => {
    return localStorage.getItem("USER_TTS_MODEL") || 'gemini-3.1-flash-tts-preview';
};

export const setTtsModel = (model: string) => {
    localStorage.setItem("USER_TTS_MODEL", model);
};

export const getTtsVoice = (): string => {
    return localStorage.getItem("USER_TTS_VOICE") || 'Kore';
};

export const setTtsVoice = (voice: string) => {
    localStorage.setItem("USER_TTS_VOICE", voice);
};

export const structurePdfText = async (rawText: string): Promise<string> => {
    try {
        const apiKey = getApiKey();
        const response = await fetch("/api/structure", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ rawText, apiKey }),
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || "Metin temizlenirken sunucu hatası oluştu.");
        }

        const data = await response.json();
        return data.text;
    } catch (error: any) {
        console.error("Error structuring PDF text:", error);
        throw new Error(error.message || "Metin yapılandırılırken bir hata oluştu. Lütfen PDF dosyanızı kontrol edip tekrar deneyin.");
    }
};

export const generateSpeech = async (text: string, chunkId?: number): Promise<{ audio: string; sentences: any[] }> => {
    try {
        const apiKey = getApiKey();
        const activeModel = getTtsModel();
        const activeVoice = getTtsVoice();

        const response = await fetch("/api/generate-speech", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                text,
                model: activeModel,
                voice: activeVoice,
                apiKey,
                chunkId,
            }),
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || "Ses oluşturulurken sunucu hatası oluştu.");
        }

        const data = await response.json();
        return {
            audio: data.audio,
            sentences: data.sentences || [],
        };
    } catch (error: any) {
        console.error("Error generating speech:", error);
        throw new Error(error.message || "Ses dosyası oluşturulurken bir hata oluştu.");
    }
};

export const chatWithAssistant = async (
    message: string,
    history: { role: 'user' | 'assistant'; text: string }[],
    markers: any[],
    isPlayingCombined?: boolean,
    currentChunkIndex?: number
): Promise<{ text: string; functionCalls: any[] | null }> => {
    try {
        const apiKey = getApiKey();
        const response = await fetch("/api/chat-assistant", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ message, history, markers, apiKey, isPlayingCombined, currentChunkIndex }),
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || "Asistan sunucu hatası verdi.");
        }

        return await response.json();
    } catch (error: any) {
        console.error("Error chatting with assistant:", error);
        throw new Error(error.message || "Asistan bağlantısında bir sorun oluştu.");
    }
};

export const saveCombinedMarkers = async (sentences: any[]): Promise<void> => {
    try {
        await fetch("/api/save-combined-markers", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ sentences }),
        });
    } catch (error) {
        console.error("Error saving combined markers:", error);
    }
};

