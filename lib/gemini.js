/**
 * @fileoverview Production-grade Gemini API wrapper
 * @author Siddhazntx
 */

// Since constants.js is loaded first in importScripts, YTV_CONFIG is already available.
// We remove the import and try/catch blocks entirely.

self.GeminiAPI = (() => {

    let activeController = null;
    let lastRequestTime = 0;

    const REQUEST_COOLDOWN = 1500;
    const REQUEST_TIMEOUT = 60000;

    /**
     * Safely extracts text from a Gemini Interactions API response
     */
    function extractText(data, apiKey = "") {
        if (!data || typeof data !== "object") {
            throw new Error("Invalid response from Gemini Interactions API.");
        }

        const status = typeof data.status === "string"
            ? data.status.toLowerCase()
            : "";

        if (status === "failed" || status === "cancelled") {
            const detail = data?.error?.message
                ? sanitizeMessage(data.error.message, apiKey)
                : `Interaction ${status}.`;
            throw new Error(detail);
        }

        const textParts = [];

        if (Array.isArray(data.steps)) {
            for (const step of data.steps) {
                if (step?.type !== "model_output") continue;

                if (typeof step.content === "string" && step.content.length > 0) {
                    textParts.push(step.content);
                    continue;
                }

                if (Array.isArray(step.content)) {
                    for (const item of step.content) {
                        if (
                            item?.type === "text" &&
                            typeof item.text === "string" &&
                            item.text.length > 0
                        ) {
                            textParts.push(item.text);
                        } else if (
                            !item?.type &&
                            typeof item?.text === "string" &&
                            item.text.length > 0
                        ) {
                            textParts.push(item.text);
                        }
                    }
                }
            }
        }

        if (textParts.length === 0 && Array.isArray(data.outputs)) {
            for (const output of data.outputs) {
                if (
                    output?.type === "text" &&
                    typeof output.text === "string" &&
                    output.text.length > 0
                ) {
                    textParts.push(output.text);
                }
            }
        }

        const fullText = textParts.join("").trim();

        if (!fullText) {
            if (status && status !== "completed") {
                throw new Error(
                    `Gemini interaction did not complete (status: ${status}).`
                );
            }
            return null;
        }

        return fullText;
    }

    /**
     * Sleep utility
     */
    function delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Redacts API key material from logs and user-facing error messages
     */
    function sanitizeMessage(message, apiKey = "") {
        let text = typeof message === "string"
            ? message
            : String(message || "Unknown error occurred.");

        if (apiKey) {
            text = text.split(apiKey).join("[REDACTED]");
        }

        text = text.replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");
        text = text.replace(/\b(?:AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z._-]{10,})\b/g, "[REDACTED]");

        return text;
    }

    /**
     * Creates timeout signal with cleanup handle
     */
    function createTimeoutSignal(timeout) {
        const controller = new AbortController();

        const timerId = setTimeout(() => {
            controller.abort("Request timeout");
        }, timeout);

        return {
            controller,
            clear: () => clearTimeout(timerId)
        };
    }

    /**
     * Main Gemini Vision Request
     */
    async function askVisionModel(base64Image, userPrompt, options = {}) {

        let timeoutHandle = null;
        let apiKey = "";

        try {

            // -------------------------------
            // RATE LIMITING
            // -------------------------------

            const now = Date.now();

            if (now - lastRequestTime < REQUEST_COOLDOWN) {
                throw new Error("Please wait before sending another request.");
            }

            lastRequestTime = now;

            // -------------------------------
            // CANCEL PREVIOUS REQUEST
            // -------------------------------

            if (activeController) {
                activeController.abort();
            }

            timeoutHandle = createTimeoutSignal(
                options.timeout || REQUEST_TIMEOUT
            );
            activeController = timeoutHandle.controller;

            // -------------------------------
            // API KEY & MODEL PREFERENCE
            // -------------------------------

            // Read directly from chrome.storage.local for service worker compatibility
            let storedKey;
            let storedModel;
            try {
                const result = await chrome.storage.local.get([
                    YTV_CONFIG.STORAGE.API_KEY,
                    YTV_CONFIG.STORAGE.MODEL_PREF
                ]);
                storedKey = result[YTV_CONFIG.STORAGE.API_KEY];
                storedModel = result[YTV_CONFIG.STORAGE.MODEL_PREF];
            } catch (err) {
                throw new Error(
                    "Failed to retrieve settings from storage."
                );
            }

            apiKey = typeof storedKey === "string" ? storedKey.trim() : "";

            if (!apiKey || apiKey.includes("•")) {
                throw new Error(
                    "No valid Gemini API key found. Add one in extension settings."
                );
            }

            // -------------------------------
            // CLEAN IMAGE & MIME TYPE
            // -------------------------------

            if (!base64Image || typeof base64Image !== "string") {
                throw new Error(
                    "No captured image found. Please capture a video region first."
                );
            }

            const dataUrlMatch = base64Image.match(
                /^data:(image\/[a-z0-9.+-]+);base64,/i
            );
            const mimeType = dataUrlMatch?.[1]?.toLowerCase() || "image/jpeg";
            const rawBase64Data = (
                dataUrlMatch
                    ? base64Image.slice(dataUrlMatch[0].length)
                    : base64Image
            ).trim();

            if (!rawBase64Data) {
                throw new Error(
                    "Captured image data is empty. Please capture a video region first."
                );
            }

            // -------------------------------
            // MODEL (ignore deprecated stored prefs)
            // -------------------------------

            const defaultModel =
                YTV_CONFIG.API.DEFAULT_MODEL || "gemini-3.5-flash-lite";
            const allowedModels =
                YTV_CONFIG.API.AVAILABLE_MODELS || [defaultModel];
            const validStoredModel = allowedModels.includes(storedModel)
                ? storedModel
                : null;

            if (storedModel && !validStoredModel) {
                // Migrate deprecated stored model preference so it never overrides the new default
                chrome.storage.local
                    .set({ [YTV_CONFIG.STORAGE.MODEL_PREF]: defaultModel })
                    .catch(() => {});
            }

            const model =
                options.model ||
                validStoredModel ||
                defaultModel;

            // -------------------------------
            // ENDPOINT (Interactions API)
            // -------------------------------

            const endpoint =
                YTV_CONFIG.API.INTERACTIONS_URL ||
                "https://generativelanguage.googleapis.com/v1beta/interactions";

            // -------------------------------
            // PAYLOAD (Multimodal Interactions Input)
            // -------------------------------

            const payload = {
                model,
                input: [
                    {
                        type: "text",
                        text:
                            userPrompt ||
                            "Explain the code visible in this image."
                    },
                    {
                        type: "image",
                        data: rawBase64Data,
                        mime_type: mimeType
                    }
                ]
            };

            if (typeof options.maxTokens === "number") {
                payload.generation_config = {
                    max_output_tokens: options.maxTokens
                };
            }

            // -------------------------------
            // FETCH WITH RETRY
            // -------------------------------

            let response;

            for (let attempt = 1; attempt <= 3; attempt++) {

                try {

                    response = await fetch(endpoint, {
                        method: "POST",

                        headers: {
                            "Content-Type": "application/json",
                            "x-goog-api-key": apiKey
                        },

                        body: JSON.stringify(payload),

                        signal: activeController.signal
                    });

                    if (response.ok) break;

                    const isRetryable = response.status >= 500 || response.status === 429;
                    if (isRetryable && attempt < 3) {
                        await delay(1000 * attempt);
                        continue;
                    }

                    const errorData = await response.json().catch(() => null);
                    const rawApiMsg = errorData?.error?.message;
                    const sanitizedApiMsg = rawApiMsg
                        ? sanitizeMessage(rawApiMsg, apiKey)
                        : response.statusText || "Request rejected by Gemini API.";

                    const apiErr = new Error(
                        `Gemini API error (HTTP ${response.status}): ${sanitizedApiMsg}`
                    );
                    apiErr.status = response.status;
                    apiErr.nonRetryable = !isRetryable;
                    throw apiErr;

                } catch (err) {

                    if (
                        err === "Request timeout" ||
                        err?.name === "AbortError" ||
                        activeController?.signal?.aborted ||
                        err?.nonRetryable ||
                        attempt >= 3
                    ) {
                        throw err;
                    }

                    await delay(1000 * attempt);
                }
            }

            // -------------------------------
            // PARSE RESPONSE
            // -------------------------------

            const data = await response.json();

            const text = extractText(data, apiKey);

            if (!text) {
                throw new Error("Gemini returned an empty response.");
            }

            return {
                success: true,
                text,
                raw: data
            };

        } catch (error) {

            if (error === "Request timeout" || activeController?.signal?.reason === "Request timeout") {
                console.error("[YTV_Gemini]", "Request timed out.");
                return {
                    success: false,
                    error: "Request timed out."
                };
            }

            if (error?.name === "AbortError") {
                console.error("[YTV_Gemini]", "Request cancelled.");
                return {
                    success: false,
                    error: "Request cancelled."
                };
            }

            const safeErrorMessage = sanitizeMessage(
                error?.message || "Unknown error occurred.",
                apiKey
            );

            console.error("[YTV_Gemini]", safeErrorMessage);

            return {
                success: false,
                error: safeErrorMessage,
                status: error?.status
            };

        } finally {

            timeoutHandle?.clear();
            activeController = null;
        }
    }

    return {
        askVisionModel
    };

})();

// Set on window for content scripts (if YTV_CONFIG is available)
if (typeof window !== "undefined" && typeof YTV_CONFIG !== "undefined") {
    window.YTV_Gemini = self.GeminiAPI;
}