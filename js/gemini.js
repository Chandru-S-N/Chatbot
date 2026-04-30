// ============================================================
//  ShopMind AI — Gemini Proxy Client (SSE stream + user context)
// ============================================================

/**
 * callGeminiStream — sends messages to /api/chat and streams Gemini tokens.
 *
 * Before sending, it fetches the current user's context (name + orders)
 * from /api/user/context if the user is logged in, so the backend system
 * prompt can be personalised with their real order history.
 *
 * @param {null}     _apiKey  — unused (key is on the server)
 * @param {Array}    messages — [{role,parts:[{text}]}]
 * @param {string}   persona  — 'shopper'|'quick'|'deal'
 * @param {Function} onChunk  — (chunkText, accumulated) called per token
 * @param {Function} onDone   — (fullText) called when stream ends
 * @param {Function} onError  — (errorMsg) called on any failure
 */
async function callGeminiStream(_apiKey, messages, persona, onChunk, onDone, onError) {
  try {
    // ── Read auth from localStorage ──────────────────────────
    const smToken = localStorage.getItem('sm_token');
    const smUser  = JSON.parse(localStorage.getItem('sm_user') || 'null');

    // ── Session tracking ──────────────────────────────────────
    const sessionId = sessionStorage.getItem('sm_session_id') || ('session-' + Date.now());
    sessionStorage.setItem('sm_session_id', sessionId);

    // ── Fetch user's order context if logged in ───────────────
    let userContext = null;
    if (smToken && smUser) {
      try {
        const ctxRes = await fetch('/api/user/context', {
          headers: { 'Authorization': 'Bearer ' + smToken }
        });
        if (ctxRes.ok) userContext = await ctxRes.json();
      } catch (_) { /* silently skip if offline */ }
    }

    // ── Build request body ────────────────────────────────────
    const body = {
      messages,
      persona,
      sessionId,
      userId:      smUser?.id    || null,
      userName:    smUser?.name  || null,
      userRole:    smUser?.role  || 'guest',
      userOrders:  userContext?.orders || []    // user's real order list
    };

    // ── POST to streaming chat endpoint ───────────────────────
    const response = await fetch('/api/chat', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body)
    });

    if (!response.ok) {
      let errMsg = `Server error ${response.status}`;
      try { const j = await response.json(); errMsg = j.error || errMsg; } catch (_) {}
      onError(errMsg);
      return;
    }

    // ── Read SSE stream ───────────────────────────────────────
    const reader  = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer   = '';
    let fullText = '';
    let done     = false;

    while (!done) {
      const { done: streamDone, value } = await reader.read();
      if (streamDone) break;

      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split('\n\n');
      buffer = parts.pop(); // keep incomplete last part

      for (const part of parts) {
        for (const line of part.split('\n')) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();

          if (raw === '[DONE]') { done = true; break; }

          try {
            const parsed = JSON.parse(raw);
            if (parsed.error) { onError(parsed.error); done = true; break; }
            if (parsed.text)  { fullText += parsed.text; onChunk(parsed.text, fullText); }
          } catch (_) {}
        }
        if (done) break;
      }
    }

    // ── Flush any remaining buffer ────────────────────────────
    if (buffer) {
      for (const line of buffer.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (raw === '[DONE]') break;
        try {
          const parsed = JSON.parse(raw);
          if (parsed.text) { fullText += parsed.text; onChunk(parsed.text, fullText); }
        } catch (_) {}
      }
    }

    onDone(fullText);

  } catch (err) {
    onError(err.message || 'Network error — is the server running?');
  }
}
