#!/usr/bin/env python3
"""
exportar_erp.py  —  "API simulada" do ERP (somente LEITURA).

Le TODAS as colecoes do Firestore do projeto controle-fardos-rfid e grava
um unico arquivo erp_dados.json (foto do momento). Depois, qualquer pergunta
sobre os dados e respondida lendo esse arquivo (ver consultar_erp.py).

Seguranca:
  - nao grava nada no Firebase (so le)
  - a chave NAO fica no codigo: vem da variavel FIREBASE_SERVICE_ACCOUNT
    (JSON completo) ou de GOOGLE_APPLICATION_CREDENTIALS (caminho do arquivo)
  - ignora colecoes de senha/acesso (portal_clientes) e corta textos gigantes
    (fotos em base64)
Uso:  python3 exportar_erp.py [saida.json]
"""
import json, os, sys, datetime
import firebase_admin
from firebase_admin import credentials, firestore

IGNORAR = {"portal_clientes"}          # tem senha de cliente
MAX_TXT = 2000                          # corta base64/fotos
SAIDA = sys.argv[1] if len(sys.argv) > 1 else "erp_dados.json"

def cred():
    j = os.environ.get("FIREBASE_SERVICE_ACCOUNT")
    if j:
        return credentials.Certificate(json.loads(j))
    return credentials.ApplicationDefault()

def limpa(v):
    if isinstance(v, dict):
        return {k: limpa(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [limpa(x) for x in v]
    if isinstance(v, str) and len(v) > MAX_TXT:
        return v[:80] + f"...[cortado {len(v)} caracteres]"
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.isoformat()
    if hasattr(v, "path"):               # referencia de documento
        return v.path
    if isinstance(v, bytes):
        return f"[bytes {len(v)}]"
    return v

def le_colecao(col):
    out = {}
    for d in col.stream():
        item = limpa(d.to_dict() or {})
        # subcolecoes (ex.: portal_estoque/<id>/docs)
        subs = {}
        for s in d.reference.collections():
            subs[s.id] = le_colecao(s)
        if subs:
            item["_sub"] = subs
        out[d.id] = item
    return out

def main():
    firebase_admin.initialize_app(cred())
    db = firestore.client()
    dados = {"_gerado_em": datetime.datetime.now().isoformat(), "colecoes": {}}
    for col in db.collections():
        if col.id in IGNORAR:
            continue
        dados["colecoes"][col.id] = le_colecao(col)
        print(f"{col.id}: {len(dados['colecoes'][col.id])} docs")
    with open(SAIDA, "w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False)
    print("OK ->", SAIDA, f"({os.path.getsize(SAIDA)/1e6:.1f} MB)")

if __name__ == "__main__":
    main()
