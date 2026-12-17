// Cloudflare Worker "pergunte-erp": recebe a pergunta + dados do ERP, confere o login
// do Firebase e chama a API do Claude (modelo economico). A CHAVE FICA SO AQUI,
// como segredo do Worker (ANTHROPIC_API_KEY). Nada de segredo neste arquivo.
//
// Variaveis do Worker (Settings > Variables):
//   ANTHROPIC_API_KEY  (Secret)   chave do Claude Console
//   ADMINS             (Text)     e-mails permitidos, separados por virgula
//   MODELO             (Text, opcional)  padrao: claude-haiku-5-5
const PROJETO = "controle-fardos-rfid";
const ORIGEM = "https://diegogfollonier-wq.github.io";
const JWK_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

const cors = o => ({ "Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "content-type, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" });
const resp = (obj, status, o) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...cors(o) } });
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), c => c.charCodeAt(0));

async function verificaToken(token) {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) throw new Error("token invalido");
  const head = JSON.parse(new TextDecoder().decode(b64(h)));
  const pay = JSON.parse(new TextDecoder().decode(b64(p)));
  const jwks = await (await fetch(JWK_URL, { cf: { cacheTtl: 3600 } })).json();
  const jwk = jwks.keys.find(k => k.kid === head.kid);
  if (!jwk || head.alg !== "RS256") throw new Error("chave desconhecida");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(s), new TextEncoder().encode(h + "." + p));
  const agora = Date.now() / 1000;
  if (!ok || pay.aud !== PROJETO || pay.iss !== "https://securetoken.google.com/" + PROJETO || pay.exp < agora) throw new Error("login invalido");
  return String(pay.email || "").toLowerCase();
}

const SISTEMA = `Voce e o assistente de dados do ERP da Ecotriagem/Ciclare (logistica de fardos reciclaveis, Brusque-SC).
Responda em portugues, curto e direto, usando SOMENTE os dados enviados em JSON na pergunta.
Regras: saidas/vendas em kg (peso da NF), estoque pode ser em fardos; nao invente numeros; se faltar dado, diga o que falta;
mostre pequenas tabelas quando ajudar; ao somar, diga o periodo e quantas notas entraram; desconsidere os clientes Sutco e Engepecas.
Colecoes: expedicao_notas (notas/cargas, peso em kg), estoque_contagens (contagem diaria), prensa_veolia (producao Veolia),
certificados_cdf e mtr_docs (MTR/CDF), expedicao_precos, teste_pesagens (pesagens da balanca).`;

export default {
  async fetch(req, env) {
    const o = req.headers.get("Origin") || "";
    const permitido = o === ORIGEM ? o : ORIGEM;
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(permitido) });
    if (req.method !== "POST" || o !== ORIGEM) return resp({ erro: "nao permitido" }, 403, permitido);
    try {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const email = await verificaToken(token);
      const admins = String(env.ADMINS || "").toLowerCase().split(",").map(x => x.trim()).filter(Boolean);
      if (!admins.includes(email)) return resp({ erro: "usuario sem permissao" }, 403, permitido);
      const { pergunta, dados } = await req.json();
      if (!pergunta || String(pergunta).length > 2000) return resp({ erro: "pergunta invalida" }, 400, permitido);
      const corpo = String(dados || "").slice(0, 450000);
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: env.MODELO || "claude-haiku-5-5", max_tokens: 1500, system: SISTEMA,
          messages: [{ role: "user", content: "DADOS (JSON):\n" + corpo + "\n\nPERGUNTA: " + pergunta }] })
      });
      const j = await r.json();
      if (!r.ok) return resp({ erro: (j.error && j.error.message) || "erro na API" }, 502, permitido);
      const texto = (j.content || []).filter(c => c.type === "text").map(c => c.text).join("\n");
      return resp({ resposta: texto, uso: j.usage || null }, 200, permitido);
    } catch (e) {
      return resp({ erro: String(e.message || e) }, 401, permitido);
    }
  }
};
