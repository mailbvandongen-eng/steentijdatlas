"""Toon stukken tekst rond trefwoorden uit een met dans_pdf_tekst.py opgehaald rapport.

  python3 scripts/fase3/dans_trefwoord.py 10.17026/AR/ABC123 ['(vuursteen|mesolit)'] [max aantal, standaard 12]
Standaard zoekt het op vuursteen, mesolit-, paleolit-, neolit-, steentijd en artefact.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G


def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    t = open(os.path.join(G.DANS, 'txt', sys.argv[1].replace('/', '_') + '.txt')).read()
    t = re.sub(r'[ \t]+', ' ', t)
    pat = re.compile(sys.argv[2] if len(sys.argv) > 2 else r'(vuursteen|mesolit|paleolit|neolit|steentijd|artefact)', re.I)
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 12
    laatste, c = -1000, 0
    for m in pat.finditer(t):
        if m.start() - laatste < 600: continue
        laatste = m.start(); c += 1
        print('--', t[max(0, m.start() - 250):m.end() + 350].replace('\n', ' '))
        if c >= n: break


if __name__ == '__main__':
    main()
