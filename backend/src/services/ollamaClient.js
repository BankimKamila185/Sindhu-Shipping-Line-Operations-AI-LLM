import { dataStore } from '../store/dataStore.js';

export async function checkOllamaHealth() {
  const cfg = dataStore.getRuntimeConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  try {
    const res = await fetch(`${cfg.ollamaBaseUrl}/api/tags`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { available: false, models: [], configuredModel: cfg.ollamaModel, modelInstalled: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const models = Array.isArray(data.models) ? data.models.map((m) => m.name) : [];
    const modelInstalled = models.some(
      (name) => name === cfg.ollamaModel || name.startsWith(`${cfg.ollamaModel}:`)
    );
    return {
      available: true,
      baseUrl: cfg.ollamaBaseUrl,
      configuredModel: cfg.ollamaModel,
      modelInstalled,
      models,
    };
  } catch (err) {
    return {
      available: false,
      baseUrl: cfg.ollamaBaseUrl,
      configuredModel: cfg.ollamaModel,
      modelInstalled: false,
      models: [],
      error: err.name === 'AbortError' ? 'Timeout reaching Ollama' : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callOllamaAgent({ systemPrompt, userPrompt, fallbackBuilder }) {
  const cfg = dataStore.getRuntimeConfig();
  const startedAt = Date.now();

  if (cfg.demoModePreferred) {
    const est = estimateDemoTokens(systemPrompt, userPrompt);
    const content = fallbackBuilder();
    return {
      source: 'demo-deterministic',
      model: cfg.ollamaModel,
      latencyMs: Date.now() - startedAt,
      promptTokens: Math.round(est * 0.72),
      evalTokens: Math.round(est * 0.28),
      tokenUsage: est,
      content,
      rawText: JSON.stringify(content),
      ollamaUsed: false,
      fallbackReason: 'Demo mode preferred in runtime settings',
    };
  }

  const controller = new AbortController();
  const timeoutMs = Math.min(Math.max(Number(cfg.ollamaTimeoutMs) || 45000, 3000), 60000);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${cfg.ollamaBaseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.ollamaModel,
        stream: false,
        format: 'json',
        options: {
          temperature: 0.15,
          num_predict: 220,
        },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const est = estimateDemoTokens(systemPrompt, userPrompt);
      const content = fallbackBuilder();
      return {
        source: 'demo-fallback',
        model: cfg.ollamaModel,
        latencyMs,
        promptTokens: Math.round(est * 0.72),
        evalTokens: Math.round(est * 0.28),
        tokenUsage: est,
        content,
        rawText: JSON.stringify(content),
        ollamaUsed: false,
        fallbackReason: `Ollama returned ${res.status}: ${errText.slice(0, 120) || 'Model unavailable'}`,
      };
    }

    const json = await res.json();
    const rawText = json?.message?.content || '';
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    const promptTokens = Number(json?.prompt_eval_count || 0);
    const evalTokens = Number(json?.eval_count || 0);
    const totalTokens = promptTokens + evalTokens || estimateDemoTokens(systemPrompt, userPrompt, rawText);

    return {
      source: 'ollama-local',
      model: cfg.ollamaModel,
      latencyMs,
      promptTokens,
      evalTokens,
      tokenUsage: totalTokens,
      content: parsed && typeof parsed === 'object' ? { ...fallbackBuilder(), ...parsed } : fallbackBuilder(rawText),
      rawText,
      ollamaUsed: true,
      fallbackReason: null,
    };
  } catch (err) {
    const est = estimateDemoTokens(systemPrompt, userPrompt);
    const content = fallbackBuilder();
    return {
      source: 'demo-fallback',
      model: cfg.ollamaModel,
      latencyMs: Date.now() - startedAt,
      promptTokens: Math.round(est * 0.72),
      evalTokens: Math.round(est * 0.28),
      tokenUsage: est,
      content,
      rawText: JSON.stringify(content),
      ollamaUsed: false,
      fallbackReason: err.name === 'AbortError' ? 'Ollama request timed out' : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testOllamaDirect(prompt = 'Summarize container CONT-1024 upgrade from 20ft to 40ft Electronics in 1 sentence.') {
  return callOllamaAgent({
    systemPrompt: 'You are Sindhu Shipping AI Assistant. Reply strictly in JSON with keys: {"status": "ok", "reply": string}.',
    userPrompt: prompt,
    fallbackBuilder: () => ({
      status: 'fallback',
      reply: 'Local Ollama was unavailable, so deterministic fallback responded.',
    }),
  });
}

function estimateDemoTokens(systemPrompt, userPrompt, reply = '') {
  const chars = (systemPrompt?.length || 0) + (userPrompt?.length || 0) + (reply?.length || 220);
  return Math.max(2400, Math.round(chars * 2.2 + 2100));
}
