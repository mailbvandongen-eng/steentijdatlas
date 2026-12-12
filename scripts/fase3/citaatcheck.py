"""Controleert of de citaten uit werk/fase3/*.json letterlijk in de (opnieuw opgehaalde) bron staan."""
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


def tekst(url):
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
            t = tekst(f"https://archaeology.datastations.nl/api/access/datafile/{df['id']}")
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
        return subprocess.run(['pdftotext', '-q', fn, '-'], capture_output=True, text=True).stdout
    try: t = data.decode('utf-8')
    except UnicodeDecodeError: t = data.decode('latin-1')   # oude ARCHIS-bestanden zijn latin-1
    if not re.search(r'<(html|body|head|p|div)[ >]', t[:5000].lower()): return t   # platte tekst (bv. ARCHIS-1-bestanden): geen HTML-filter
    return html.unescape(re.sub(r'<[^>]+>', ' ', t))
def hoofd():
    uit = {}
    for fn in sorted(glob.glob(sys.argv[1] + '/*.json')):
        d = json.load(open(fn)); b = {x['tmp_id']: x for x in d['bronnen']}
        items = [('bew', x) for x in d.get('beweringen', [])] + [('vondst', x) for x in d.get('vondsten', [])]
        # liggingscitaten van vindplaatsen (sinds 1.17.0 ook gecontroleerd)
        for v in d.get('vindplaatsen', []):
            L = v.get('ligging') or {}
            if L.get('citaat'): items.append(('ligging', {'citaat': L['citaat'], 'bronnen': L['bronnen'], 'tekst': v['naam']}))
        for soort, x in items:
            c = x.get('citaat');
            if not c: uit.setdefault(fn, []).append((soort, 'GEEN CITAAT', x.get('tekst') or x.get('omschrijving'))); continue
            stukken = re.split(r'\.\.\.|…|\[.*?\]|\(W\d+\)|\(N\d+\)|" *\+ *"|\s/\s', c)
            delen = [p for p in stukken if len(norm(p)) > 25] or [p for p in stukken if len(norm(p)) >= 20]   # korte tabelregels (ARCHIS-1): minimaal 20 tekens
            gevonden = None
            for r in x.get('bronnen', []):
                br = b.get(r['id'])
                if not br or not br.get('url'): continue
                if br['url'] not in NORMCACHE:
                    t = tekst(br['url'])
                    NORMCACHE[br['url']] = None if t is None else norm(t)
                nt = NORMCACHE[br['url']]
                if nt is None: gevonden = gevonden or 'onbereikbaar'; continue
                if delen and all(norm(p)[:60] in nt for p in delen): gevonden = 'ok'; break
                gevonden = 'NIET GEVONDEN'
            uit.setdefault(fn, []).append((soort, gevonden or 'geen url', (x.get('tekst') or x.get('omschrijving'))[:90]))
    for fn, r in uit.items():
        from collections import Counter
        print(os.path.basename(fn), Counter(s for _, s, _ in r))
        for soort, s, t in r:
            if s != 'ok': print('   ', s, '|', soort, '|', t)


if __name__ == '__main__':
    hoofd()
