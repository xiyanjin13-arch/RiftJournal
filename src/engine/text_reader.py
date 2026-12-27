"""Local PP-OCRv4 inference for horizontal game UI text. No network or external OCR process."""
from pathlib import Path
import os
os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["OMP_NUM_THREADS"]="1"
import cv2 as cv
import numpy as np
import onnxruntime as ort
import unicodedata
cv.setNumThreads(2)
ROOT=Path(__file__).resolve().parents[1]
def patch(im,x,y,w,h):
    a,b=max(0,round(x)),max(0,round(y))
    return im[b:max(b,round(y+h)),a:max(a,round(x+w))]
def norm(s):
    return unicodedata.normalize("NFKC",s).strip().replace('／','/').replace('∕','/').replace('⁄','/').replace('∶',':')
class Reader:
    def __init__(self):
        self._sessions={}
    def model(self,task):
        if task not in self._sessions:
            cfg=ort.SessionOptions()
            cfg.intra_op_num_threads=min(4,max(1,(os.cpu_count() or 2)//2))
            cfg.inter_op_num_threads=1
            cfg.add_session_config_entry('session.intra_op.allow_spinning','0')
            cfg.add_session_config_entry('session.inter_op.allow_spinning','0')
            cfg.log_severity_level=3
            self._sessions[task]=ort.InferenceSession(str(ROOT/'models'/('ch_PP-OCRv4_'+task+'_infer.onnx')),sess_options=cfg,providers=['CPUExecutionProvider'])
            if task=='rec':
                self.chars=['']+self._sessions[task].get_modelmeta().custom_metadata_map['character'].splitlines()+[' ']
        return self._sessions[task]

    def classify(self,crops):
        if not len(crops):return []
        model=self.model('rec')
        key=model.get_inputs()[0].name
        val=[('',0.) for _ in crops]
        widths=[min(1080,max(12,round(48*img.shape[1]/max(1,img.shape[0])))) for img in crops]
        order=sorted((i for i,c in enumerate(crops) if c.size>6),key=lambda i:widths[i])
        for start in range(0,len(order),8):
            ids=order[start:start+8]
            width=max(64,((max(widths[i] for i in ids)+7)//8)*8)
            batch=np.zeros((len(ids),3,48,width),'f')
            for j,i in enumerate(ids):
                sample=cv.resize(crops[i],(widths[i],48),interpolation=cv.INTER_CUBIC)
                batch[j,:,:,:widths[i]]=sample.transpose(2,0,1).astype('f')/127.5-1
            pred=model.run(None,{key:batch})[0]
            for i,scores in zip(ids,pred):
                seq=scores.argmax(1)
                take=(seq!=0) & np.r_[True,seq[1:]!=seq[:-1]]
                if np.any(take):
                    text=''.join(self.chars[n] for n in seq[take])
                    val[i]=(norm(text),round(float(np.mean(scores[np.where(take)[0],seq[take]])),3))
        return val

    def boxes(self,im,maximum=1536):
        h,w=im.shape[:2]
        scale=min(maximum/max(w,h),3 if max(w,h)<640 else 1.5)
        a,b=[max(32,int(round(n*scale/32))*32) for n in [w,h]]
        x=(cv.resize(im,(a,b),interpolation=cv.INTER_LINEAR).astype('f')/255.-np.array([.485,.456,.406],'f'))/np.array([.229,.224,.225],'f')
        model=self.model('det')
        out=model.run(None,{model.get_inputs()[0].name:x.transpose(2,0,1)[None]})[0][0,0]
        mask=(out>.28).astype(np.uint8)
        contours,_=cv.findContours(mask,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)
        boxes=[]
        for contour in contours:
            x,y,l,t=cv.boundingRect(contour)
            if l<3 or t<3 or t>l*2 or t>b*.38:continue
            if float(out[y:y+t,x:x+l].mean())<.40:continue
            pad=max(1,1.55*l*t/(2*(l+t)))
            x1=max(0,int((x-pad)*w/a))
            y1=max(0,int((y-pad)*h/b))
            x2=min(w,round((x+l+pad)*w/a))
            y2=min(h,round((y+t+pad)*h/b))
            if x2-x1>=3 and y2-y1>=4:
                boxes.append((x1,y1,x2,y2))
        return sorted(boxes,key=lambda v:(v[1],v[0]))[:320]

    def scan(self,im,maximum=1536):
        boxes=self.boxes(im,maximum)
        values=self.classify([im[t:b,l:r] for l,t,r,b in boxes])
        return [dict(t=t,p=p,x=(x1+x2)/2,y=(y1+y2)/2,w=x2-x1,h=y2-y1)
                for (t,p),(x1,y1,x2,y2) in zip(values,boxes) if p>.32 and t]
reader=Reader()
