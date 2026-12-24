"""Builds the app's data files from tools/courses/*.txt and the Lichess opening names.

  python tools/build_data.py [names_dir]     (needs: pip install chess)

Every move is checked for legality. Add your own course by adding a .txt file and re-running.
"""
import glob, json, os, re, sys
import chess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def key(b):
    return ' '.join(b.fen().split()[:3])

def parse_line(text, where):
    b, out, pending = chess.Board(), [], None
    for tok in re.findall(r'\{[^}]*\}|\S+', text):
        if tok[0] == '{':
            body = tok[1:-1].strip()
            if body[0] == '?': pending = body[1:].strip()
            elif out: out[-1]['c'] = body
            else: raise SystemExit(f'{where}: comment before first move')
            continue
        if re.fullmatch(r'\d+\.(\.\.)?', tok): continue
        try: mv = b.parse_san(tok)
        except ValueError as e: raise SystemExit(f'{where}: {tok}: {e}')
        m = {'s': b.san(mv)}
        if pending: m['q'] = pending; pending = None
        b.push(mv); out.append(m)
    return out

def courses():
    res = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'tools', 'courses', '*.txt'))):
        c, line = None, None
        for raw in open(f, encoding='utf8'):
            raw = raw.strip()
            if not raw: continue
            if raw.startswith('@'):
                tag, rest = raw[1:].split(' ', 1); p = [x.strip() for x in rest.split(' | ')]
                if tag == 'course': c = dict(id=p[0], name=p[1], side=p[2], vs=p[3], tag=p[4], plans=[], ideas={}, lines=[])
                elif tag == 'about': c['about'] = rest
                elif tag == 'plan': c['plans'].append(p)
                elif tag == 'idea': c['ideas'][p[0].replace('...', '')] = p[1]
                elif tag == 'line': line = dict(name=p[0], w=int(p[1]), sum=p[2]); c['lines'].append(line)
            else: line['m'] = parse_line(raw, f"{c['name']} / {line['name']}")
        played = {m['s'] for l in c['lines'] for i, m in enumerate(l['m']) if (i % 2 == 0) == (c['side'] == 'w')}
        for s in set(c['ideas']) - played: print('  unused idea', c['id'], s)
        res.append(c)
    return res

def names(d):
    """Position graph: 'placement turn castling' -> 'nameIdx|san:count san:count'"""
    nm, nodes = [], {}
    for v in 'abcde':
        for row in list(open(os.path.join(d, v + '.tsv'), encoding='utf8'))[1:]:
            eco, name, pgn = row.rstrip('\n').split('\t')
            i = len(nm); nm.append([eco, name, re.sub(r'\d+\.\s*', '', pgn)])
            b = chess.Board()
            for s in nm[-1][2].split():
                mv = b.parse_san(s); n = nodes.setdefault(key(b), [None, {}])
                n[1][b.san(mv)] = n[1].get(b.san(mv), 0) + 1
                b.push(mv)
            n = nodes.setdefault(key(b), [None, {}])
            if n[0] is None: n[0] = i
    return nm, {k: ('' if n[0] is None else str(n[0])) + '|' + ' '.join(f'{s}:{c}' for s, c in sorted(n[1].items(), key=lambda x: -x[1])) for k, n in nodes.items()}

if __name__ == '__main__':
    cs = courses()
    with open(os.path.join(ROOT, 'data', 'courses.js'), 'w', encoding='utf8') as f:
        f.write('window.COURSES=' + json.dumps(cs, ensure_ascii=False, separators=(',', ':')) + ';')
    for c in cs: print(c['id'], len(c['lines']), 'lines', sum('q' in m for l in c['lines'] for m in l['m']), 'ideas')
    if len(sys.argv) > 1:
        nm, nodes = names(sys.argv[1])
        with open(os.path.join(ROOT, 'data', 'names.js'), 'w', encoding='utf8') as f:
            f.write('window.NAMES=' + json.dumps(nm, ensure_ascii=False, separators=(',', ':')) + ';window.NODES=' + json.dumps(nodes, separators=(',', ':')) + ';')
        print(len(nm), 'names', len(nodes), 'positions')
