#!/usr/bin/env python3
"""Print SHA-256 records for files under a directory; does not modify source files."""
import argparse, hashlib, json
from pathlib import Path

def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for c in iter(lambda:f.read(1024*1024), b''): h.update(c)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('directory', type=Path)
    ap.add_argument('--output', type=Path, default=None)
    a=ap.parse_args()
    root=a.directory.resolve()
    if not root.is_dir(): raise SystemExit(f'Not a directory: {root}')
    rows=[]
    for p in sorted(root.rglob('*')):
        if p.is_file(): rows.append({'path':p.relative_to(root).as_posix(),'size_bytes':p.stat().st_size,'sha256':digest(p)})
    payload={'root':str(root),'files':rows}
    out=json.dumps(payload,indent=2)
    if a.output: a.output.write_text(out+'\n',encoding='utf-8')
    else: print(out)
if __name__=='__main__': main()
