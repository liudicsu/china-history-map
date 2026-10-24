"""List dash-like black strokes beside the lavender border band of a standard map (BM-4).

Usage: python docs/review/border_dashes.py map_rgb.png OUT.json

Border symbols on GS(2023)2767 / GS(2020)4628 are a black line with a lavender
band. A solid 国界 forms a few huge connected black components along the band;
an 未定国界 long-dash line breaks into many short components. The script prints
the large (solid) components and writes every short component (pixel count
20-2000) as [count, x, y] (bounding-box centre) to OUT.json; clusters of short
components along the band are the dashed segments.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
Image.MAX_IMAGE_PIXELS=None
import sys
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
r,g,b=a[...,0],a[...,1],a[...,2]
black=(r<90)&(g<90)&(b<90)
blue=(b>200)&(r<210)&(r>120)&(g<210)&((b-r)>25)   # lavender band
near=ndi.binary_dilation(blue,iterations=25)
bb=black&near
lab,n=ndi.label(bb,structure=np.ones((3,3)))
sl=ndi.find_objects(lab)
sizes=ndi.sum(bb,lab,range(1,n+1))
print('components',n)
big=[(i,s) for i,s in enumerate(sizes) if s>2000]
print('big',[(int(s),sl[i]) for i,s in big])
small=[i for i,s in enumerate(sizes) if 20<=s<=2000]
cs=[ (int(sizes[i]), (sl[i][1].start+sl[i][1].stop)//2,(sl[i][0].start+sl[i][0].stop)//2) for i in small]
import json; json.dump(cs,open(sys.argv[2],'w'))
print(len(cs))
