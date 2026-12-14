"""Controle van de literatuurbeweringen (1.34.0): elk letterlijk citaat („...”) in de beweringen en elk liggingscitaat met 'pdf-p.' moet op een van de
genoemde pdf-pagina's (of een aangrenzende) in de brontekst van de oogst staan. Geen niet-gevonden toegestaan. Zoekt ook naar persoonsnaampatronen.
Gebruik: python3 -I scripts/literatuur/controle.py"""
import json, os, re, sys, gzip, unicodedata
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OOGST = '/root/gisdata/steentijd/oogst-reeksen'
def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '', s)
def sl(u): return re.sub(r'^https?://(www\.)?', '', (u or '').rstrip('/')).lower()
bron_doc = {}
for l in open(f'{OOGST}/bronnen.jsonl', encoding='utf-8'):
    b = json.loads(l); bron_doc.setdefault(sl(b.get('download_url') or b['url']), []).append(b['bron_id'])
bronnen = {b['id']: b for b in json.load(open(f'{REPO}/data/bronnen.json', encoding='utf-8'))}
_P = {}
def pagina(doc):
    if doc not in _P:
        t = gzip.open(f'{OOGST}/cache/tekst/{doc}.txt.gz', 'rt', errors='replace').read()
        _P[doc] = [norm(re.sub(r'-\s*\n\s*', '', p)) for p in t.split('\f')]
    return _P[doc]
def staat(docs, q, paginas):
    return any(_staat(d, q, paginas) for d in (docs or []))
def _staat(doc, q, paginas):
    P = pagina(doc)
    delen = [d for d in re.split(r'…|\.\.\.', q) if len(norm(d)) >= 12]
    cand = {x + d for x in paginas for d in (-1, 0, 1)}
    return all(any(1 <= p <= len(P) and norm(d) in P[p - 1] for p in cand) for d in delen) if delen else False
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bouw import NAAM
ok = fout = 0; namen = []
def pags(r): return [int(x) for x in re.findall(r'\d+', r.get('pagina', ''))] if str(r.get('pagina', '')).startswith('pdf-p.') else []
geb = json.load(open(f'{REPO}/data/gebieden.geojson', encoding='utf-8'))['features']
for f in geb:
    p = f['properties']
    if 'literatuur-1.34.0' not in (p.get('verdieping') or []): continue
    for b in p.get('beweringen', []):
        refs = [r for r in b.get('bronnen', []) if str(r.get('pagina', '')).startswith('pdf-p.')]
        if not refs: continue
        doc = bron_doc.get(sl(bronnen[refs[0]['id']].get('url')))
        pg = pags(refs[0])
        qs = re.findall(r'„(.+?)”(?= en|\.?$|\.? )', b['tekst']) or re.findall(r'„(.+?)”', b['tekst'])
        for q in qs:
            (ok, fout) = (ok + 1, fout) if doc and staat(doc, q, pg) else (ok, fout + 1)
            if not (doc and staat(doc, q, pg)): print('NIET GEVONDEN', p['id'], p['naam'], q[:100])
        if NAAM.search(b['tekst']): namen.append((p['id'], b['tekst'][:120]))
vp = json.load(open(f'{REPO}/data/vindplaatsen.geojson', encoding='utf-8'))['features']
for f in vp:
    for r in f['properties'].get('ligging', {}).get('bronnen', []):
        if str(r.get('pagina', '')).startswith('pdf-p.') and r.get('citaat'):
            doc = bron_doc.get(sl(bronnen[r['id']].get('url')))
            if doc and staat(doc, r['citaat'], pags(r)): ok += 1
            else: fout += 1; print('NIET GEVONDEN (ligging)', f['properties']['id'], r['citaat'][:100])
            if NAAM.search(r['citaat']): namen.append((f['properties']['id'], r['citaat']))
print('citaten gevonden:', ok, '; niet gevonden:', fout, '; naampatronen:', namen)
sys.exit(1 if fout or namen else 0)
