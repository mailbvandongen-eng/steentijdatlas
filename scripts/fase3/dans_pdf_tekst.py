"""Haal van de datasets uit werk/dans/near.json (dans_vak.py) alle open pdf's op en zet de tekst in werk/dans/txt/<doi>.txt.

pdf's tot 80 MB, tijdelijk op schijf (daarna gewist); `pdftotext -layout` (poppler) is nodig. Hervat waar het ophield.
Daarna lezen met dans_trefwoord.py. Opdracht: python3 scripts/fase3/dans_pdf_tekst.py
"""
import json, os, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G

TXT, TMP = os.path.join(G.DANS, 'txt'), os.path.join(G.DANS, 'dl')


def haal(doi):
    out = os.path.join(TXT, doi.replace('/', '_') + '.txt')
    if os.path.exists(out): return doi, 'cached'
    try:
        files = json.load(urllib.request.urlopen('https://archaeology.datastations.nl/api/datasets/:persistentId/?persistentId=doi:' + doi, timeout=60))['data']['latestVersion']['files']
    except Exception:
        return doi, 'ERR meta'
    teksten = []
    for f in files:
        df = f['dataFile']
        if f.get('restricted') or df.get('contentType') != 'application/pdf' or df.get('filesize', 0) > 80e6: continue
        fn = os.path.join(TMP, f'{df["id"]}.pdf')
        try:
            if not os.path.exists(fn): open(fn, 'wb').write(urllib.request.urlopen(f'https://archaeology.datastations.nl/api/access/datafile/{df["id"]}', timeout=120).read())
            t = subprocess.run(['pdftotext', '-q', '-layout', fn, '-'], capture_output=True, text=True, timeout=120).stdout
            teksten.append(f'=== FILE {df["id"]} {df.get("filename")}\n' + t)
        except Exception:
            pass
        finally:
            if os.path.exists(fn): os.remove(fn)
    open(out, 'w').write('\n'.join(teksten))
    return doi, len(teksten)


def main():
    d = json.load(open(os.path.join(G.DANS, 'near.json')))
    dois = {i[4:] for v in d.values() for _, i, _ in v['items']}   # 'doi:10.17026/...' -> doi
    os.makedirs(TXT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
    with ThreadPoolExecutor(6) as ex:
        for r in ex.map(haal, sorted(dois)): print(r)


if __name__ == '__main__':
    main()
