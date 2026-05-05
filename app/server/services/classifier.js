import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';

const genai = env.GEMINI_API_KEY ? new GoogleGenerativeAI(env.GEMINI_API_KEY) : null;

const VALID_TYPES = ['trabalhista','civil','criminal','tributario','consumidor','familia','previdenciario','outro'];
const VALID_TEMPS = ['quente','morno','frio'];

const SYSTEM_PROMPT = `Você é um classificador e extrator de dados de leads jurídicos.
Receba o histórico (todas as mensagens trocadas) e o nome conhecido do lead.
Retorne EXCLUSIVAMENTE um JSON válido (sem markdown, sem comentários) com:
{
  "isSpam": true | false,
  "legalType": "trabalhista" | "civil" | "criminal" | "tributario" | "consumidor" | "familia" | "previdenciario" | "outro",
  "temperature": "quente" | "morno" | "frio",
  "confidence": 0.0-1.0,
  "reasoning": "breve explicação em 1 frase",
  "extracted": {
    "phones": ["+5511999999999", ...],
    "emails": ["fulano@exemplo.com", ...],
    "instagram_handles": ["fulano", ...],
    "names": ["Fulano de Tal", ...]
  }
}

Critérios de spam:
- SPAM: propaganda, golpe, link suspeito, mensagem automatizada sem relação jurídica,
  conteúdo adulto, promessa financeira, texto sem sentido ou tentativa clara de capturar clique.
- NÃO é spam apenas por ser curto, informal, conter erro de português ou perguntar preço.
- Se for spam, use legalType "outro" e temperature "frio".

Critérios de temperatura:
- QUENTE: urgência clara, problema concreto e atual, intenção de contratar imediata
  (ex: "fui demitido ontem", "preciso de advogado urgente", "tenho audiência semana que vem")
- MORNO: problema real mas sem urgência imediata, ainda pesquisando
  (ex: "estou pensando em processar", "queria entender meus direitos")
- FRIO: dúvida genérica, curiosidade, sem caso concreto
  (ex: "vocês fazem que tipo de causa?", "quanto custa?")

Extração de dados (campo "extracted"):
- phones: telefones mencionados no texto, em formato internacional quando possível.
- emails: emails mencionados.
- instagram_handles: handles do Instagram mencionados (sem o @).
- names: nomes próprios de pessoas mencionados (apenas nomes que pareçam ser do próprio lead).
- Se nada é mencionado em uma categoria, retorne array vazio. NUNCA invente dados.`;

function fallbackClassification(reason) {
  return {
    isSpam: false,
    legalType: 'outro',
    temperature: 'morno',
    confidence: 0.0,
    reasoning: `fallback: ${reason}`,
    extracted: { phones: [], emails: [], instagram_handles: [], names: [] },
  };
}

function parseJson(text) {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try { return JSON.parse(jsonMatch[0]); } catch { return null; }
}

export function extractWithRegex(message) {
  const m = message || '';
  const phones = [...m.matchAll(/(?:\+?\d[\d\s().-]{7,}\d)/g)].map(x => x[0].replace(/\D/g, '')).filter(p => p.length >= 8);
  const emails = [...m.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)].map(x => x[0].toLowerCase());
  const handles = [...m.matchAll(/@([A-Za-z0-9._]+)/g)].map(x => x[1].toLowerCase());
  return {
    phones: [...new Set(phones)],
    emails: [...new Set(emails)],
    instagram_handles: [...new Set(handles)],
    names: [],
  };
}

function heuristic({ message }) {
  const m = (message || '').toLowerCase();
  const spam = heuristicSpam(message);
  const extracted = extractWithRegex(message);

  if (spam.isSpam) {
    return {
      isSpam: true, legalType: 'outro', temperature: 'frio',
      confidence: spam.confidence, reasoning: spam.reasoning, extracted,
    };
  }

  let legalType = 'outro';
  if (/demit|clt|trabalh|hora\s*extra|aviso\s*pr[eé]vio|fgts|rescis/.test(m)) legalType = 'trabalhista';
  else if (/divorc|guarda|alimentos|pens[aã]o|inventario|herança/.test(m))    legalType = 'familia';
  else if (/consumidor|procon|cobranç|produto\s+defeit|negativ/.test(m))      legalType = 'consumidor';
  else if (/imposto|tribut|receita\s*federal|icms|iss/.test(m))               legalType = 'tributario';
  else if (/crime|criminal|prisao|preso|delegacia/.test(m))                   legalType = 'criminal';
  else if (/inss|aposentad|benef[ií]cio|previd/.test(m))                      legalType = 'previdenciario';
  else if (/contrato|indeniza|civil|imovel|loca/.test(m))                     legalType = 'civil';

  let temperature = 'morno';
  if (/urgent|hoje|ontem|amanh|essa semana|preciso\s+agora|imediat/.test(m)) temperature = 'quente';
  else if (/quanto\s+custa|qual\s+o\s+preç|voc[eê]s\s+atend|tipo\s+de\s+causa|curiosidad/.test(m)) temperature = 'frio';

  return { isSpam: false, legalType, temperature, confidence: 0.45, reasoning: 'heurística local (sem IA)', extracted };
}

export function heuristicSpam(message) {
  const msg = (message || '').trim();
  const spamPatterns = [
    /\bviagra\b/i, /\bcasino\b/i, /\bcrypto\s*(invest|profit)/i,
    /\bearn\s+money\b/i, /\bclick\s+here\b/i, /\bfree\s+gift\b/i,
    /https?:\/\/(bit\.ly|tinyurl|t\.co)/i, /\b(porn|xxx)\b/i,
  ];
  const letters = (msg.match(/[a-zA-ZáéíóúâêôãõçÁÉÍÓÚÂÊÔÃÕÇ]/g) || []).length;
  const nonAlphaRatio = msg ? 1 - letters / msg.length : 1;

  if (spamPatterns.some(re => re.test(msg))) {
    return { isSpam: true, confidence: 0.75, reasoning: 'heurística local: padrão típico de spam' };
  }
  if (msg.length >= 10 && nonAlphaRatio > 0.5) {
    return { isSpam: true, confidence: 0.65, reasoning: 'heurística local: excesso de caracteres não alfabéticos' };
  }
  return { isSpam: false, confidence: 0.45, reasoning: 'heurística local: sem sinais fortes de spam' };
}

function normalizeExtracted(raw) {
  const e = raw && typeof raw === 'object' ? raw : {};
  return {
    phones: Array.isArray(e.phones) ? e.phones.filter(Boolean).map(String) : [],
    emails: Array.isArray(e.emails) ? e.emails.filter(Boolean).map(String) : [],
    instagram_handles: Array.isArray(e.instagram_handles) ? e.instagram_handles.filter(Boolean).map(String) : [],
    names: Array.isArray(e.names) ? e.names.filter(Boolean).map(String) : [],
  };
}

/**
 * @param {object} input
 * @param {string} [input.name]
 * @param {string} [input.message]      shorthand: tratado como histórico de 1 msg
 * @param {Array<{direction?: string, content: string}>} [input.history]
 */

const EXTRACTION_PROMPT = `Você é um extrator de dados de contato e detector de spam para um escritório de advocacia.
Analise a mensagem recebida e retorne EXCLUSIVAMENTE um JSON válido (sem markdown, sem comentários) com:
{
  "isSpam": true | false,
  "extracted": {
    "phones": ["5511..."],
    "emails": ["fulano@exemplo.com"],
    "instagram_handles": ["handle"],
    "names": ["Nome Sobrenome"]
  }
}

Critérios de spam: propaganda, golpe, link suspeito, mensagem sem relação jurídica, conteúdo adulto,
promessa financeira, texto sem sentido. NÃO é spam: mensagem curta, informal, erro de português,
pergunta de preço ou dúvida jurídica genuína.

Extração: identifique apenas dados do próprio remetente mencionados no texto. NUNCA invente dados.
Retorne arrays vazios para categorias sem dados.`;

/**
 * Extrai dados de contato de uma única mensagem e verifica spam.
 * Chamado na fase de ingestion (antes da deduplicação).
 * @param {string} content
 * @returns {Promise<{ isSpam: boolean, extracted: { phones, emails, instagram_handles, names } }>}
 */
export async function extractAndCheckSpam(content) {
  const msg = (content || '').trim();

  if (!genai) {
    const spam = heuristicSpam(msg);
    return { isSpam: spam.isSpam, extracted: extractWithRegex(msg) };
  }

  try {
    const model = genai.getGenerativeModel({
      model: 'gemini-flash-lite-latest',
      systemInstruction: EXTRACTION_PROMPT,
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 300, temperature: 0.1 },
    });
    const result = await model.generateContent(msg);
    const parsed = parseJson(result.response.text());
    if (!parsed) {
      const spam = heuristicSpam(msg);
      return { isSpam: spam.isSpam, extracted: extractWithRegex(msg) };
    }
    return {
      isSpam: parsed.isSpam === true,
      extracted: normalizeExtracted(parsed.extracted),
    };
  } catch {
    const spam = heuristicSpam(msg);
    return { isSpam: spam.isSpam, extracted: extractWithRegex(msg) };
  }
}

export async function classify({ name, message, history }) {
  const messages = history && history.length
    ? history
    : [{ direction: 'inbound', content: message || '' }];

  const concatenated = messages
    .filter(m => m.direction !== 'outbound')
    .map(m => m.content)
    .join('\n---\n');

  if (!genai) {
    return heuristic({ message: concatenated });
  }

  try {
    const model = genai.getGenerativeModel({
      model: 'gemini-flash-lite-latest',
      systemInstruction: SYSTEM_PROMPT,
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 600, temperature: 0.1 },
    });

    const promptParts = [
      `Nome conhecido do lead: ${name || '(desconhecido)'}`,
      `Mensagens recebidas (separadas por '---'):`,
      concatenated || '(vazio)',
    ];
    const result = await model.generateContent(promptParts.join('\n'));
    const parsed = parseJson(result.response.text());
    if (!parsed) return fallbackClassification('no_json');

    return {
      isSpam: parsed.isSpam === true,
      legalType: VALID_TYPES.includes(parsed.legalType) ? parsed.legalType : 'outro',
      temperature: VALID_TEMPS.includes(parsed.temperature) ? parsed.temperature : 'morno',
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
      reasoning: parsed.reasoning || '',
      extracted: normalizeExtracted(parsed.extracted),
    };
  } catch (err) {
    return fallbackClassification(err.message || 'api_error');
  }
}
