#!/usr/bin/env python3
"""
consultar_erp.py — ajudantes para perguntar sobre erp_dados.json.
Uso rapido:
  python3 consultar_erp.py resumo                 # colecoes e quantidade
  python3 consultar_erp.py campos expedicao_notas # campos de uma colecao
  python3 consultar_erp.py ver expedicao_notas 5  # 5 primeiros docs
  python3 consultar_erp.py buscar 391             # acha texto em tudo
Em Python:  from consultar_erp import carrega; D = carrega(); D['expedicao_notas']
"""
import json, sys, collections

def carrega(arq="erp_dados.json"):
    return json.load(open(arq, encoding="utf-8"))["colecoes"]

def main():
    a = sys.argv[1:]
    if not a: return print(__doc__)
    D = carrega()
    if a[0] == "resumo":
        for k, v in sorted(D.items()): print(f"{k}: {len(v)}")
    elif a[0] == "campos":
        c = collections.Counter(f for d in D[a[1]].values() for f in d)
        for f, n in c.most_common(): print(f, n)
    elif a[0] == "ver":
        for i, (k, d) in enumerate(D[a[1]].items()):
            if i >= int(a[2] if len(a) > 2 else 3): break
            print(k, json.dumps(d, ensure_ascii=False)[:600])
    elif a[0] == "buscar":
        t = a[1].lower()
        for c, docs in D.items():
            for k, d in docs.items():
                s = json.dumps(d, ensure_ascii=False).lower()
                if t in s or t in k.lower(): print(c, k, s[:200])
main() if __name__ == "__main__" else None
