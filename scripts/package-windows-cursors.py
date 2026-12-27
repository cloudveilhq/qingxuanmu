"""Package existing original renders as multi-resolution Windows CUR resources.
Only build-time Pillow is used; the application needs no extra runtime dependency.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import json, struct
root=Path(__file__).resolve().parents[1]
source=root/'out/cursor-render'
target=root/'cursor-schemes/qingxuanmu'
target.mkdir(parents=True,exist_ok=True)
manifest=json.loads((source/'manifest.json').read_text('utf-8'))
for cursor in manifest:
    if not cursor['role']: continue
    frames=[]
    for frame in cursor['sizes']:
        image=Image.open(source/frame['file']).convert('RGBA');w,h=image.size
        rgba=image.tobytes();pixels=bytearray();mask=bytearray();stride=((w+31)//32)*4
        for y in reversed(range(h)):
            row=bytearray(stride)
            for x in range(w):
                r,g,b,a=rgba[(y*w+x)*4:(y*w+x)*4+4];pixels.extend((b,g,r,a))
                if not a: row[x//8]|=1<<(7-x%8)
            mask.extend(row)
        dib=struct.pack('<IiiHHIIiiII',40,w,h*2,1,32,0,len(pixels),0,0,0,0)+pixels+mask
        frames.append((w,h,frame['hotspot'],dib))
    offset=6+16*len(frames);entries=bytearray();body=bytearray()
    for w,h,(hx,hy),dib in frames:
        entries.extend(struct.pack('<BBBBHHII',w,h,0,0,hx,hy,len(dib),offset));body.extend(dib);offset+=len(dib)
    (target/(cursor['role']+'.cur')).write_bytes(struct.pack('<HHH',0,2,len(frames))+entries+body)
(target/'manifest.json').write_text(json.dumps([{'role':c['role'],'file':c['role']+'.cur','name':c['label'],'sizes':[s['size'] for s in c['sizes']],'hotspots':[s['hotspot'] for s in c['sizes']]} for c in manifest if c['role']],ensure_ascii=False,indent=2),'utf-8')
preview=Image.new('RGB',(700,((len(manifest)+4)//5)*112),'#132a3a');draw=ImageDraw.Draw(preview)
for i,c in enumerate(manifest):
    x=(i%5)*140;y=(i//5)*112
    preview.paste(Image.open(source/(c['name']+'-48.png')),(x+46,y+10),Image.open(source/(c['name']+'-48.png')))
    draw.text((x+8,y+72),c['name'],fill='#d6f4ff')
preview.save(root/'assets/cursors/infinite/preview.png')
windows=[c for c in manifest if c['role']]
preview=Image.new('RGB',(700,((len(windows)+4)//5)*112),'#132a3a');draw=ImageDraw.Draw(preview)
for i,c in enumerate(windows):
    x=(i%5)*140;y=(i//5)*112;image=Image.open(source/(c['name']+'-48.png'));preview.paste(image,(x+46,y+10),image);draw.text((x+8,y+72),c['role'],fill='#d6f4ff')
preview.save(target/'preview.png')
print('Windows CUR package:',target)
