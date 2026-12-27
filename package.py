"""Create a portable archive from the generated build manifest, never a whole work folder."""
import hashlib
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent
BUILD = ROOT / 'build'
DEST = ROOT / 'dist'
VERSION = '1.3.0'


def package():
    DEST.mkdir(exist_ok=True)
    archive = DEST / f'RiftJournal-v{VERSION}-Windows-x64.zip'
    files = (BUILD / 'build-files.txt').read_text('utf-8').splitlines()
    files += ['web/icons.png', 'web/catalog.json', 'Journal.exe']
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as target:
        for name in sorted(set(files)):
            path = (BUILD / name).resolve()
            if BUILD not in path.parents or path.suffix.lower() in ('.db','.sqlite','.sqlite3','.bak','.log'):
                raise ValueError(f'Unexpected package member: {name}')
            target.write(path, '峡谷手记.exe' if name == 'Journal.exe' else name)
        target.write(ROOT / 'docs/usage.txt', '使用说明.txt')
        target.write(ROOT / 'NOTICE.md', 'NOTICE.md')
    with zipfile.ZipFile(archive) as target:
        if target.testzip() or '峡谷手记.exe' not in target.namelist():
            raise RuntimeError('Archive is incomplete')
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (DEST / 'SHA256SUMS.txt').write_text(f'{digest}  {archive.name}\n', 'ascii')
    print(f'OK {archive.name}  SHA-256 {digest}')


if __name__ == '__main__':
    package()
