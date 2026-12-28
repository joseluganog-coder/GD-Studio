"""GD Studio icon: square, dense, step-sequencer grid in the official palette.
Re-runnable: python3 scripts/make-gd-icons.py (needs Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent.parent
BG=(16,16,20,255); PANEL=(32,32,41,255); PURPLE=(134,87,245,255); LILAC=(172,139,255,255); GREEN=(69,214,154,255); DIM=(58,58,72,255)
PATTERN=[[1,0,0,0],[0,0,1,0],[1,0,1,0],[0,1,0,1]]
def icon(size):
    ss=4; s=size*ss; img=Image.new("RGBA",(s,s),BG); d=ImageDraw.Draw(img)
    m=s*0.10; gap=s*0.045; cell=(s-2*m-3*gap)/4
    for r,row in enumerate(PATTERN):
        for c,on in enumerate(row):
            x=m+c*(cell+gap); y=m+r*(cell+gap)
            fill=(GREEN if (r==3 and on) else PURPLE if on else DIM)
            if on and c==2: fill=LILAC
            d.rectangle([x,y,x+cell,y+cell],fill=fill)
    return img.resize((size,size),Image.LANCZOS)
for name,size in [("32x32.png",32),("128x128.png",128),("128x128@2x.png",256),("icon.png",512),("source.png",1024)]:
    icon(size).save(ROOT/"app/icons"/name)
icon(256).save(ROOT/"app/icons/icon.ico",sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
icon(64).save(ROOT/"ui/public/favicon.png")
icon(256).save(ROOT/"site/img/icon.png")
print("GD icons written")
