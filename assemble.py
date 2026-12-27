"""Assemble a relocatable offline distribution from the checked local binary wheels."""
import zipfile, shutil, hashlib, sys, os
from pathlib import Path
ROOT=Path(__file__).resolve().parent
D=ROOT/'deps'
APP=ROOT/'build'
RT=APP/'runtime'
WEB=APP/'web'
LIB=RT/'packages'
for p in [APP,RT,WEB,LIB,APP/'models',APP/'licenses',APP/'engine']:
    p.mkdir(exist_ok=True,parents=True)

built=set()
def output(dest,data):
    built.add(dest.relative_to(APP).as_posix())
    dest.parent.mkdir(exist_ok=True,parents=True)
    if not dest.exists() or dest.read_bytes()!=data:
        dest.write_bytes(data)
def unpack():
    with zipfile.ZipFile(D/'python.zip') as z:
        for path in z.namelist():
            if not path.endswith(('.cat','._pth')) and not path.endswith('/'):
                output(RT/path,z.read(path))
    output(RT/'python312._pth',b'python312.zip\n.\npackages\n..\\engine\n')
    with zipfile.ZipFile(D/'webview.zip') as z:
        for f in ['lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt']:
            output(APP/Path(f).name if f.endswith('.dll') else APP/'licenses'/'WebView2.txt',z.read(f))
    from prepare import LOCK
    for wheel in (ROOT/k for k in LOCK if k.endswith('.whl')):
        with zipfile.ZipFile(wheel) as z:
            for name in z.namelist():
                if name.endswith('/'):continue
                if wheel.name.startswith('rapidocr_'):
                    if name.endswith('.onnx') and 'v4_' in name:
                        output(APP/'models'/Path(name).name,z.read(name))
                    continue
                if any(x in name for x in ('/tests/','/test/','/testing/tests/','/benchmarks/','/datasets/','/examples/','/include/','/doc/','/f2py/','/distutils/','/tools/','/transformers/','/quantization/','/orttraining/','opencv_videoio_ffmpeg','/data/haarcascade')) and 'license' not in name.lower():
                    continue
                if name.endswith(('.pdb','.pyi','.lib','.cpp','.md','.h','/RECORD')) and 'license' not in name.lower():continue
                output(LIB/name,z.read(name))
                if name.startswith('numpy.libs/msvcp140-') and name.endswith('.dll'):
                    output(RT/'msvcp140.dll',z.read(name))
    for f in (ROOT/'vendor').glob('*.txt'):
        output(APP/'licenses'/f.name, f.read_bytes())
    output(WEB/'glyphs.js',(ROOT/'vendor'/'glyphs.js').read_bytes())
    output(APP/'licenses'/'riotgames.pem',(D/'riotgames.pem').read_bytes())
if __name__=='__main__':
    if 'runtime' in sys.argv:unpack()
    for folder in ['engine','web']:
        for f in (ROOT/'src'/folder).rglob('*'):
            if f.is_file() and f.suffix in ('.py','.js','.css','.html','.svg','.json','.png') and '__pycache__' not in f.parts:
                output(APP/f.relative_to(ROOT/'src'),f.read_bytes())

    if 'runtime' in sys.argv:
        (APP/'build-files.txt').write_text('\n'.join(sorted(built))+'\n',encoding='utf8')
