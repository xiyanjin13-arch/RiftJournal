"""Single-owner stdio RPC for the Windows host. No HTTP listener."""
import json,os,sys,base64,binascii
from pathlib import Path
os.environ['OPENCV_IO_MAX_IMAGE_PIXELS']='28000000'
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
from library import Library,Problem,rows_csv
from matches import parse_json
from client import Connector,index,LocalError
class Service:
    def __init__(self,folder):
        self.lib=Library(Path(folder)/'matches.sqlite3')
        self.link=Connector()
    def request(self,op,args):
        if op=='list':return self.lib.all()
        if op=='save':return self.lib.save(args['rows'])
        if op=='edit':return self.lib.edit(args['row'])
        if op=='include':return self.lib.include(args['ids'],args['enabled'])
        if op=='backup':return self.lib.backup()
        if op=='restore':return self.lib.restore(args['text'].lstrip('\ufeff'))
        if op=='csv':
            which=set(args['ids']) if 'ids' in args else None
            return rows_csv([r for r in self.lib.all() if which is None or r['uid'] in which])
        if op=='json':
            if len(args['text'])>20*1024*1024:raise Problem('对局文件需小于 20 MB')
            return parse_json(args['text'].lstrip('\ufeff'))
        if op=='analyze':
            if len(args['data'])>31*1024*1024:raise Problem('单张图片不能超过 22 MB')
            from vision import analyze_bytes
            return analyze_bytes(base64.b64decode(args['data'],validate=True),bool(args.get('extra')))
        if op=='akari':return index()
        if op=='recent':return self.link.recent()
        if op=='details':return self.link.details(args['ids'])
        raise Problem('不支持的操作')
def run(folder):
    sys.stdin.reconfigure(encoding='utf-8',errors='strict')
    sys.stdout.reconfigure(encoding='utf-8',errors='strict',line_buffering=True)
    app=Service(folder)
    for line in sys.stdin:
        rid=None
        try:
            if len(line)>64*1024*1024:raise Problem('本次导入体积过大')
            req=json.loads(line)
            rid=req.get('id')
            result=app.request(req['op'],req.get('args') or {})
            reply={'id':rid,'ok':True,'value':result}
            encoded=json.dumps(reply,ensure_ascii=False,allow_nan=False,separators=(',',':'))
        except Exception as e:
            if isinstance(e,(Problem,LocalError)):message=str(e)
            elif isinstance(e,json.JSONDecodeError):message='无法读取 JSON 格式，请检查文件'
            elif isinstance(e,ValueError) and str(e).startswith(('图片','请选择','单张','请使用','没有找到','文件不')):message=str(e)
            elif isinstance(e,(ImportError,ModuleNotFoundError)):message='未能启动本机识别引擎，请确认软件文件完整，并已安装 Microsoft Visual C++ 运行库（x64）。'
            else:message='未能处理本次请求，请检查数据、图片或本机存储后重试。'
            encoded=json.dumps(dict(id=rid,ok=False,error=message),ensure_ascii=False)
        sys.stdout.write(encoded+'\n')
if __name__=='__main__':
    run(sys.argv[1] if len(sys.argv)>1 else Path(os.environ['LOCALAPPDATA'])/'RiftJournal'/'data')
