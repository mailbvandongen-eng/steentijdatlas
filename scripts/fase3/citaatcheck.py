"""Controleert of de citaten uit werk/fase3 (ook de submappen, zoals aanvullen/) letterlijk in de (opnieuw opgehaalde) bron staan.

  python3 scripts/fase3/citaatcheck.py werk/fase3

Bestanden zonder `bronnen` (bijvoorbeeld wachtrij.json) worden overgeslagen en genoemd. Een citaat met delen gescheiden door ' ... ' mag
korte delen hebben (ARCHIS-2-waarnemingsrijen waarvan de kolommen met personen zijn weggelaten): die delen moeten dan in dezelfde rij staan,
dus binnen 400 genormaliseerde tekens na elkaar, in volgorde."""
import json, glob, os, re, subprocess, sys, hashlib, unicodedata, urllib.request, html
CACHE = '/root/gisdata/steentijd/bronnen'
NORMCACHE = {}   # genormaliseerde brontekst per url (grote bestanden maar een keer verwerken)
def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'-\s*\n\s*', '', s)
    return re.sub(r'[^a-z0-9]+', '', s)
def haal(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'steentijdatlas-bronnencontrole/1.0 (open-data-project)'})
    return urllib.request.urlopen(req, timeout=120).read()


def tekst(url, layout=False):
    m = re.match(r'https://doi\.org/(10\.17026/.+)', url)
    if m:   # DANS-dataset: alle openbare pdf's van de dataset samen
        try:
            meta = json.loads(haal('https://archaeology.datastations.nl/api/datasets/:persistentId/?persistentId=doi:' + m.group(1)))
            files = meta['data']['latestVersion']['files']
        except Exception:
            files = []
        delen = []
        for f in files:
            df = f['dataFile']
            if f.get('restricted') or not df.get('contentType', '').startswith('application/pdf'): continue
            t = tekst(f"https://archaeology.datastations.nl/api/access/datafile/{df['id']}", layout)
            if t: delen.append(t)
        if delen: return '\n'.join(delen)
    fn = os.path.join(CACHE, hashlib.md5(url.encode()).hexdigest())
    if not os.path.exists(fn):
        try:
            data = haal(url)
        except Exception as e:
            return None
        open(fn, 'wb').write(data)
    data = open(fn, 'rb').read()
    if data[:4] == b'%PDF':
        return subprocess.run(['pdftotext', '-q'] + (['-layout'] if layout else []) + [fn, '-'], capture_output=True, text=True).stdout
    try: t = data.decode('utf-8')
    except UnicodeDecodeError: t = data.decode('latin-1')   # oude ARCHIS-bestanden zijn latin-1
    if not re.search(r'<(html|body|head|p|div)[ >]', t[:5000].lower()): return t   # platte tekst (bv. ARCHIS-1-bestanden): geen HTML-filter
    return html.unescape(re.sub(r'<[^>]+>', ' ', t))
def woorden(s):
    return re.findall(r'[a-z0-9]+', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower())


def cellen_in_tekst(c, t):
    """Tabelcellen die in de brontekst door regelafbreking niet naast elkaar staan: alle woorden van het citaat in volgorde binnen een venster van 4 x de lengte + 12 woorden, of in willekeurige volgorde binnen 2 x de lengte + 8 woorden.
    Tweede poging: woorden die in een tabelcel over twee regels zijn afgebroken ('vuursteenfr' + 'agmenten') worden in de twee stukken gezet die echt in de tekst staan."""
    w0 = woorden(c); tw = woorden(t)
    if len(w0) < 4: return False
    from collections import Counter
    tel = Counter(tw)
    w1 = []
    for x in w0:
        k = min((k for k in range(4, len(x) - 3) if x[:k] in tel and x[k:] in tel), key=lambda k: max(tel[x[:k]], tel[x[k:]]), default=None) if len(x) >= 9 else None
        if k: w1.extend([x[:k], x[k:]])   # de zeldzaamste splitsing: de twee losse brokken van een afgebroken woord
        else: w1.append(x)
    return any(_cellen_woorden(w, tw) for w in ([w0, w1] if w1 != w0 else [w0]))


def _cellen_woorden(w, tw):
    import bisect
    pos = {}
    for i, x in enumerate(tw): pos.setdefault(x, []).append(i)
    venster = 4 * len(w) + 12
    for start in pos.get(w[0], []):
        huidig, ok = start, True
        for x in w[1:]:
            lijst = pos.get(x, [])
            k = bisect.bisect_right(lijst, huidig)
            if k >= len(lijst) or lijst[k] - start > venster: ok = False; break
            huidig = lijst[k]
        if ok: return True
    # cellen in een andere volgorde (tabel met omgebroken cellen): alle woorden binnen een venster van 2 x de lengte + 8 woorden, om het eerste woord heen
    venster = 2 * len(w) + 8
    for start in pos.get(w[0], []):
        deel = set(tw[max(0, start - venster):start + venster])
        if all(x in deel for x in w): return True
    return False


RIJ_A2 = re.compile(r'^\d+,\d+,"[^"]*","[^"]*" \.\.\. \d+,\d+')


def rij_in_tekst(delen, nt):
    """Alle delen in volgorde, elk binnen 400 tekens na het vorige (zelfde tabelrij); eerste deel mag overal beginnen."""
    start = nt.find(delen[0])
    while start != -1:
        pos, ok = start + len(delen[0]), True
        for p in delen[1:]:
            i = nt.find(p, pos, pos + 400)
            if i == -1: ok = False; break
            pos = i + len(p)
        if ok: return True
        start = nt.find(delen[0], start + 1)
    return False


AMK_URL = 'https://data.overheid.nl/dataset/80257-archeologische-monumenten-kaart--2014-'
AMKCACHE = {}
RM_URL = 'https://data.overheid.nl/dataset/81129-rijksmonumenten'
RMCACHE = {}


def rm_norm(pagina):
    """Genormaliseerde registeromschrijving en titel van een archeologisch rijksmonument 'RM-<nummer>' (rijksmonumenten.py haal)."""
    m = re.match(r'RM-(\d+)$', str(pagina or ''))
    if not m: return None
    if not RMCACHE:
        for k, v in json.load(open('/root/gisdata/steentijd/rijksmonumenten/register.json')).items():
            RMCACHE[k] = norm(' '.join(str(v.get(x) or '') for x in ('omschrijving', 'titel')))
    return RMCACHE.get(m.group(1))


def amk_norm(pagina):
    """Genormaliseerde tekst (soort en periode, omschrijving, toponiem, waarde) van een AMK-terrein 'AMK-<monumentnummer>' uit de ongewijzigde WFS-download (amk_landelijk.py haal)."""
    m = re.match(r'AMK-(\d+)$', str(pagina or ''))
    if not m: return None
    if not AMKCACHE:
        pad = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'werk', 'dans', 'amk2014.json')
        for ft in json.load(open(pad))['features']:
            p = ft['properties']
            AMKCACHE[str(p['monumentnummer'])] = norm(' '.join(str(p.get(k) or '') for k in ('txt_label', 'omschrijving', 'toponiem', 'kwaliteitswaarde')))
    return AMKCACHE.get(m.group(1))


def hoofd():
    uit = {}
    overgeslagen = []
    for fn in sorted(glob.glob(sys.argv[1] + '/**/*.json', recursive=True)):
        d = json.load(open(fn))
        if not isinstance(d, dict) or not d.get('bronnen'):
            overgeslagen.append(os.path.relpath(fn, sys.argv[1])); continue
        b = {x['tmp_id']: x for x in d['bronnen']}
        items = [('bew', x) for x in d.get('beweringen', [])] + [('vondst', x) for x in d.get('vondsten', [])]
        items += [('rm-bijwerking', {'citaat': u['citaat'], 'bronnen': [{'id': u['bron']['id'], 'pagina': u['bron']['pagina']}], 'tekst': u['tekst']}) for u in d.get('bewering_bijwerken', [])]
        # liggingscitaten van vindplaatsen (sinds 1.17.0 ook gecontroleerd)
        for v in d.get('vindplaatsen', []):
            L = v.get('ligging') or {}
            if L.get('citaat'): items.append(('ligging', {'citaat': L['citaat'], 'bronnen': L['bronnen'], 'tekst': v['naam']}))
        for soort, x in items:
            c = x.get('citaat');
            if not c and x.get('berekend'): uit.setdefault(fn, []).append((soort, 'berekend (geen citaat)', x.get('tekst')[:90])); continue
            if not c: uit.setdefault(fn, []).append((soort, 'GEEN CITAAT', x.get('tekst') or x.get('omschrijving'))); continue
            stukken = re.split(r'\.\.\.|…|\[.*?\]|\(W\d+\)|\(N\d+\)|" *\+ *"|\s/\s', c)
            delen = [p for p in stukken if len(norm(p)) > 25] or [p for p in stukken if len(norm(p)) >= 20]   # korte tabelregels (ARCHIS-1): minimaal 20 tekens
            rijdelen = None
            if RIJ_A2.match(c):   # ARCHIS 2: delen van een tabelrij (nummer, plaats-id, objectcode, kaartblad ... x,y), samen minstens 24 tekens, in volgorde in dezelfde rij
                rijdelen = [norm(p) for p in stukken if norm(p)]
                if len(rijdelen) < 2 or sum(map(len, rijdelen)) < 24: rijdelen = None
                else: delen = []
            gevonden = None
            if c.startswith('POINT(') and soort == 'ligging': uit.setdefault(fn, []).append((soort, 'berekend (geen citaat)', x.get('tekst')[:90])); continue   # middelpunt uit open linked data (RCE), geen brontekst
            for layout in (False, True):   # eerst gewone tekstvolgorde, daarna de kolomvolgorde van tabellen (pdftotext -layout)
                for r in x.get('bronnen', []):
                    br = b.get(r['id'])
                    if not br or not br.get('url'): continue
                    if br['url'] == RM_URL:   # Rijksmonumentenregister: alleen de omschrijving van het genoemde monument
                        if layout: continue
                        nt = rm_norm(r.get('pagina'))
                        if nt is None: gevonden = gevonden or 'onbereikbaar'; continue
                        if delen and all(norm(p)[:60] in nt for p in delen): gevonden = 'ok'; break
                        gevonden = 'NIET GEVONDEN'; continue
                    if br['url'] == AMK_URL:   # AMK 2014: alleen de tekst van het genoemde terrein
                        if layout: continue
                        nt = amk_norm(r.get('pagina'))
                        if nt is None: gevonden = gevonden or 'onbereikbaar'; continue
                        if delen and all(norm(p)[:60] in nt for p in delen): gevonden = 'ok'; break
                        gevonden = 'NIET GEVONDEN'; continue
                    if (br['url'], layout) not in NORMCACHE:
                        if layout and not (br['url'].startswith('https://doi.org/') or NORMCACHE.get((br['url'], False)) is not None): NORMCACHE[(br['url'], True)] = None
                        else:
                            t = tekst(br['url'], layout)
                            NORMCACHE[(br['url'], layout)] = None if t is None else norm(t)
                    nt = NORMCACHE[(br['url'], layout)]
                    if nt is None: gevonden = gevonden or 'onbereikbaar'; continue
                    if delen and all(norm(p)[:60] in nt for p in delen): gevonden = 'ok'; break
                    if rijdelen and rij_in_tekst(rijdelen, nt): gevonden = 'ok'; break
                    if not delen and not rijdelen and len(norm(c)) >= 10 and norm(c) in nt: gevonden = 'ok'; break   # korte citaten (bv. RD-hoekpunt "170.913/ 363.373")
                    if gevonden != 'ok': gevonden = 'NIET GEVONDEN'
                if gevonden == 'ok': break
            if gevonden == 'NIET GEVONDEN' and not rijdelen:   # laatste kans: elk deel van het citaat in een van de bronnen van deze bewering (gewoon, kolomvolgorde of tabelcellen in volgorde)
                bs = [b[r['id']] for r in x.get('bronnen', []) if b.get(r['id']) and b[r['id']].get('url')]
                def deel_ok(q):
                    for br in bs:
                        for lay in (False, True):
                            if norm(q)[:60] in (NORMCACHE.get((br['url'], lay)) or '#'): return 'v'
                        if cellen_in_tekst(q, tekst(br['url'], True) or ''): return 'c'
                    return None
                dl = [q for q in stukken if len(norm(q)) >= 20]
                res = [deel_ok(q) for q in dl] if dl else []
                if res and all(res): gevonden = 'ok (tabelcellen)' if 'c' in res else 'ok (verdeeld over bronnen)'
            uit.setdefault(fn, []).append((soort, gevonden or 'geen url', (x.get('tekst') or x.get('omschrijving'))[:90]))
    from collections import Counter
    tot = Counter(s for r in uit.values() for _, s, _ in r)
    for fn, r in uit.items():
        print(os.path.basename(fn), Counter(s for _, s, _ in r))
        for soort, s, t in r:
            if s not in ('ok', 'ok (tabelcellen)', 'ok (verdeeld over bronnen)', 'berekend (geen citaat)'): print('   ', s, '|', soort, '|', t)

    print('TOTAAL', dict(tot), '; bestanden:', len(uit), '; overgeslagen (geen bronnen):', overgeslagen)


if __name__ == '__main__':
    hoofd()
