"""Current Vision 01 opening, from previously approved Roderic voice master and current public SVG.
No speech synthesis, subscription, third-party fetch, or legacy private footage.
"""
import io, pathlib, subprocess as s, tempfile
from PIL import Image, ImageDraw, ImageFont
import cairosvg
O=pathlib.Path('assets')
W,H=1280,720
A=O/'trinity-eight-trailers-narration.flac'
assert A.is_file()
F=lambda n,b=False:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if b else '')+'.ttf',n)
BG='#091927';G='#f5d99f';L='#e8f1f5';M='#a9c5d3';C='#34596d'
S=[
 (0,13.425,'Engineered to Endure','CURRENT TEXAS DEVELOPMENT CONFIGURATION','Six integrated utility-core trailers, one blow fill seal packaging trailer, and one modular data center trailer. Together, they define Trinity Continuum’s current Texas development configuration.'),
 (58.163,83.123492,'One platform. Eight trailers.','WATER  /  POWER  /  THERMAL  /  COMMUNICATIONS','The complete development concept combines integrated utilities with packaging and computing extensions. Communications support monitoring and networking. This is a conceptual presentation, not a fabrication release, a certification or a guaranteed operating capacity.')]
def run(c):s.run(c,check=True,stdout=s.DEVNULL,stderr=s.DEVNULL)
def ts(t):
 x=round(t*1000);return f'{x//3600000:02}:{x//60000%60:02}:{x//1000%60:02}.{x%1000:03}'
def frame(scene):
 start,end,title,sub,spoken=scene
 im=Image.new('RGB',(W,H),BG);d=ImageDraw.Draw(im)
 d.text((55,24),'TRINITY CONTINUUM   /   VISION 01',font=F(19,True),fill=M)
 d.line((55,58,1225,58),fill=C,width=2)
 d.text((55,77),title,font=F(43,True),fill=G)
 d.text((55,136),sub,font=F(20,True),fill=L)
 art=Image.open(io.BytesIO(cairosvg.svg2png(url=str(O/'texas-eight-trailer-overview.svg'),output_width=875,output_height=421))).convert('RGBA')
 im.paste(art,((W-art.width)//2,168),art)
 d.rectangle((0,595,W,H),fill='#07131e')
 d.text((55,610),'SIX INTEGRATED UTILITY-CORE TRAILERS + BFS + MODULAR DATA CENTER',font=F(22,True),fill=G)
 d.text((55,652),'Conceptual grouping • detailed engineering and performance verification remain required',font=F(17),fill=L)
 d.text((55,685),'CURRENT OVERVIEW  /  HISTORICAL SIX-CORE FILM RETAINED SEPARATELY',font=F(14),fill=M)
 return im
with tempfile.TemporaryDirectory() as tmp:
 p=pathlib.Path(tmp);parts=[];vtt=['WEBVTT',''];elapsed=0
 for i,a in enumerate(S):
  start,end,title,sub,spoken=a;duration=end-start
  png=p/f'{i}.png';mp4=p/f'{i}.mp4';im=frame(a);im.save(png)
  if i==0:im.save(O/'trinity-vision01-current-poster.png')
  run(['ffmpeg','-y','-loop','1','-framerate','24','-i',str(png),'-ss',str(start),'-t',str(duration),'-i',str(A),'-t',str(duration),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-b:a','160k','-af','volume=-2dB','-threads','2',str(mp4)])
  parts.append(mp4)
  vtt.extend([f'{ts(elapsed)} --> {ts(elapsed+duration)}',spoken,'']);elapsed+=duration
 (p/'list').write_text(''.join(f"file '{x}'\n" for x in parts))
 run(['ffmpeg','-y','-f','concat','-safe','0','-i',str(p/'list'),'-c','copy','-movflags','+faststart',str(O/'trinity-vision01-current.mp4')])
 (O/'trinity-vision01-current.vtt').write_text('\n'.join(vtt))
 print('Vision 01 current introduction: approved narration excerpts,',elapsed,'seconds')
