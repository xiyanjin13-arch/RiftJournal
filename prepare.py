"""Fetch the pinned, redistributable build inputs, then create the offline catalog."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
import argparse
import json
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent
LOCK = json.loads((ROOT / 'assets.lock.json').read_text('utf-8'))


def retrieve(url):
    request = Request(url, headers={'User-Agent': 'RiftJournal-build/1.3'})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=70) as response:
                return response.read()
        except OSError:
            if attempt == 2:
                raise
            time.sleep(1 + attempt)


def ensure(entry, offline=False):
    name, source = entry
    dest = ROOT / name
    expected = source['sha256']
    if dest.is_file() and sha256(dest.read_bytes()).hexdigest() == expected:
        return
    if offline:
        raise ValueError(f'Offline cache missing or checksum mismatch: {name}')
    url = source['url']
    if name.endswith('.whl'):
        files = json.loads(retrieve(url))['urls']
        url = next(x['url'] for x in files if x['filename'] == dest.name and x['digests']['sha256'] == expected)
    data = retrieve(url)
    if sha256(data).hexdigest() != expected:
        raise ValueError(f'Changed upstream file: {name}. Check the version and hash before updating the lock.')
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)


def prepare(offline=False):
    with ThreadPoolExecutor(max_workers=6) as executor:
        list(executor.map(lambda entry: ensure(entry, offline), LOCK.items()))
    print(f'Checked {len(LOCK)} inputs')
    for job in (['atlas.py'], ['assemble.py', 'runtime']):
        subprocess.run([sys.executable, '-B', *job], cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--offline', action='store_true', help='Check local caches only')
    prepare(parser.parse_args().offline)
