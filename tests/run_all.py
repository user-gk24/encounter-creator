#!/usr/bin/env python3
"""Runs all browser tests. See tests/README.md.

  python3 tests/run_all.py            everything: logged out, logged in (emulator) and the cloud tests
  python3 tests/run_all.py --out      only logged out (no emulator needed)
  python3 tests/run_all.py t25 t26    only these (name or start of the name)
"""
import os, sys, subprocess, socket, time, glob, re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

def port_open(port):
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(('127.0.0.1', port)) == 0

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    only_out = '--out' in sys.argv
    server = None
    if not port_open(8000):   # the app, served from the repository
        server = subprocess.Popen([sys.executable, '-m', 'http.server', '8000', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1)
    emulator = port_open(8080) and port_open(9099)
    if not emulator and not only_out:
        print('Firebase emulator not running (ports 8080 / 9099): only the logged-out tests run. See tests/README.md.\n')
        only_out = True
    files = sorted(glob.glob(os.path.join(HERE, 't[0-9]*.py'))) + ([] if only_out else sorted(glob.glob(os.path.join(HERE, 'c[0-9]*.py'))))
    if args: files = [f for f in files if any(os.path.basename(f).startswith(a) for a in args)]
    runs = []
    for f in files:
        name = os.path.basename(f)[:-3]
        login_only = name.startswith('c') or '# runs: logged in only' in open(f, encoding='utf-8').read(400)
        if login_only and only_out: continue
        modes = [[]] if login_only else ([['--out']] if only_out else [['--out'], []])
        for m in modes:
            label = name + (' (logged out)' if m else ' (logged in)')
            t0 = time.time()
            p = subprocess.run([sys.executable, f] + m, cwd=HERE, capture_output=True, text=True, timeout=900)
            out = p.stdout + p.stderr
            fails = [l for l in out.splitlines() if l.startswith('FAIL')]
            m2 = re.search(r'== (\d+) passed, (\d+) failed', out)
            ok = p.returncode == 0 and not fails and ('ALL PASS' in out or (m2 and m2.group(2) == '0'))
            print(('ok    ' if ok else 'FAIL  ') + label + '  (%ds)' % (time.time() - t0))
            for l in fails: print('        ' + l[:300])
            if not ok and not fails: print('        ' + '\n        '.join(out.strip().splitlines()[-5:]))
            runs.append(ok)
    if server: server.terminate()
    print('\n%d of %d runs passed' % (sum(runs), len(runs)))
    sys.exit(0 if all(runs) else 1)

if __name__ == '__main__':
    main()
