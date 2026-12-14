"""Validate the optional offline calculation before installing the visibility atlas."""
import argparse
from pathlib import Path
import hashlib
import cv2
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'research'/'gis'/'work'
DEST=ROOT/'public'/'survey'/'ambient.jpg'

def finish(surface,result,install):
    cv2.setNumThreads(1)
    checksum=hashlib.sha256(surface.read_bytes()).hexdigest()
    with np.load(result,allow_pickle=False) as data:
        if str(data['source_hash'])!=checksum:
            raise ValueError('The result is for a different terrain revision')
        if str(data['quality'])!='full':raise ValueError('Refusing to install a draft')
        if data['rectangle'].tolist()!=[0,0,2881,3265]:
            raise ValueError('Incomplete campus extent')
        image=data['rgb']
        if image.dtype!=np.uint8 or image.shape!=(3265,2881,3):raise ValueError('Unexpected output')
        print('Validated',data['device'],'source',checksum)
    # Visible-light transmission is a mid-distance complement to live shadows.
    # Soften the channels differently to avoid metre-scale stairsteps.
    channels=[]
    for index,sigma,lift in [(2,1.65,.16),(1,1.95,.18),(0,1.28,.14)]:
        layer=cv2.GaussianBlur(image[:,:,index],(0,0),sigma,borderType=cv2.BORDER_REPLICATE)
        if float(layer.std())<5.0:raise ValueError('Missing visibility range')
        channels.append(cv2.convertScaleAbs(layer,alpha=1-lift,beta=lift*255))
    atlas=cv2.merge(channels)
    ok,jpg=cv2.imencode('.jpg',atlas,[cv2.IMWRITE_JPEG_QUALITY,88,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
    if not ok:raise ValueError('Unable to encode atlas')
    dst=DEST if install else result.with_suffix('.jpg')
    temp=dst.with_suffix('.tmp.jpg')
    temp.write_bytes(jpg.tobytes())
    if cv2.imread(str(temp)).shape!=atlas.shape:raise ValueError('Verification failed')
    if install and DEST.exists():
        current=DEST.read_bytes()
        cache=WORK/('ambient-'+hashlib.sha256(current).hexdigest()[:12]+'.jpg')
        if not cache.exists():cache.write_bytes(current)
    temp.replace(dst)
    print('Visibility atlas',dst.name,len(jpg),'bytes')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--input',type=Path,default=WORK/'surface.npz')
    parser.add_argument('--result',type=Path,default=WORK/'light.npz')
    parser.add_argument('--install',action='store_true')
    opt=parser.parse_args()
    finish(opt.input,opt.result,opt.install)
