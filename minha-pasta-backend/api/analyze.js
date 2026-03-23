// ─── FiltraFobia · api/analyze.js ───────────────────────────────────────────
// Vercel Serverless Function
// POST /api/analyze  →  { text: string }
// ← { issues: [{ quote, analysis, suggestion }] }
// ────────────────────────────────────────────────────────────────────────────

export default async function handler(req, res) {
  // CORS — permite a extensão Chrome chamar direto
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const { text } = req.body ?? {};
  if (!text || typeof text !== 'string' || text.trim().length < 10) {
    return res.status(400).json({ error: 'Texto inválido ou muito curto' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'OPENAI_API_KEY não configurada no Vercel' });
  }

  const SYSTEM_PROMPT = `Você é um especialista em linguagem inclusiva e comunicação não-preconceituosa.
Analise o texto recebido e identifique termos, expressões ou construções que carreguem viés ou preconceito — incluindo mas não limitado a: capacitismo, racismo, sexismo, LGBTQIA+fobia, classismo, etarismo, xenofobia.

Retorne EXCLUSIVAMENTE um JSON válido neste formato (sem markdown, sem texto antes ou depois):
{
  "issues": [
    {
      "quote": "trecho exato do texto original",
      "analysis": "explicação objetiva de por que é problemático (1-2 frases)",
      "suggestion": "alternativa inclusiva e natural"
    }
  ]
}

Se não houver nenhum problema, retorne: { "issues": [] }
Seja preciso. Não invente problemas onde não há. Retorne apenas issues reais e claros.`;

  try {
    const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.2,
        max_tokens: 1000,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user',   content: text.slice(0, 4000) },
        ],
      }),
    });

    if (!openaiRes.ok) {
      const err = await openaiRes.json();
      throw new Error(err?.error?.message ?? `OpenAI ${openaiRes.status}`);
    }

    const data    = await openaiRes.json();
    const raw     = data.choices?.[0]?.message?.content ?? '{"issues":[]}';
    const cleaned = raw.replace(/```json|```/g, '').trim();
    const parsed  = JSON.parse(cleaned);

    if (!Array.isArray(parsed?.issues)) {
      throw new Error('Resposta inesperada do modelo');
    }

    return res.status(200).json(parsed);
  } catch (err) {
    console.error('[FiltraFobia] Erro:', err.message);
    return res.status(500).json({ error: err.message });
  }
}
