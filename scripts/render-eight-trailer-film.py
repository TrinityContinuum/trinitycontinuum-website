import pathlib, subprocess as s, wave, tempfile
from PIL import Image, ImageDraw, ImageFont
O=pathlib.Path('assets'); W,H=1280,720
S=[('Eight trailers. One Continuum.','6 utility-core trailers + 2 additions','Six integrated utility-core trailers, one blow fill seal packaging trailer, and one modular data center trailer. Together, they define Trinity Continuum’s current Texas development configuration.',0),('The integrated utility core','Six trailers, coordinated functions','The utility core coordinates feedwater preparation, heating and thermal transfer, pumping and generation, secondary thermal integration, water purification and product water storage. These process topics do not represent released physical trailer allocations.',1),('Trailer 07 | BFS packaging','Separate proposed packaging trailer','The seventh trailer adds a proposed blow fill seal packaging capability. Qualified water would enter a controlled process for container forming, filling, sealing, inspection and packout. Equipment fit, capacity and regulatory approvals remain subject to verification.',2),('Trailer 08 | Modular data center','Separate proposed computing trailer','The eighth trailer adds proposed modular computing with server racks and coordinated power, cooling and networking interfaces. Heat rejection, redundancy and the concurrent load of both additions require engineering verification.',3),('One platform. Eight trailers.','Water • Power • Thermal • Communications','The complete development concept combines integrated utilities with packaging and computing extensions. Communications support monitoring and networking. This is a conceptual presentation, not a fabrication release, a certification or a guaranteed operating capacity.',0)]
F=lambda n,b=False:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if b else '')+'.ttf',n)
BG='#091927';G='#f5d99f';L='#e8f1f5';M='#a9c5d3';B='#13354a';C='#34596d'
def wrap(d,t,f,w):
 out=[];line=''
 for word in t.split():
  n=(line+' '+word).strip()
  if line and d.textlength(n,font=f)>w:out.append(line);line=word
  else:line=n
 if line:out.append(line)
 return out
def frame(a,i):
 title,sub,spoken,kind=a;im=Image.new('RGB',(W,H),BG);d=ImageDraw.Draw(im)
 d.text((60,29),'TRINITY CONTINUUM  /  TEXAS DEVELOPMENT CONCEPT',font=F(18,1),fill=M);d.line((60,65,1220,65),fill=C,width=2)
 d.text((60,85),title,font=F(48,1),fill=G);d.text((60,150),sub,font=F(25),fill=L)
 if kind in (0,1):
  for j in range(8):
   x=60+j%4*295;y=221+j//4*125;on=kind==0 or j<6;ac=G if j>=6 else '#89bfd5';fill=('#30291e' if j>=6 else B) if on else '#112330'
   d.rounded_rectangle((x,y,x+274,y+105),radius=12,fill=fill,outline=ac if on else C,width=2)
   d.text((x+15,y+12),f'{j+1:02}',font=F(32,1),fill=ac if on else M)
   label=('BFS packaging' if j==6 else 'Data center' if j==7 else 'Utility core')
   d.text((x+15,y+58),label,font=F(21,1),fill=L if on else M)
  d.text((640,489),'Conceptual grouping, not a released physical layout',font=F(22),fill=M,anchor='mt')
 else:
  labels=['Qualified water','Form • fill • seal','Inspect • pack out'] if kind==2 else ['Power & cooling','Modular computing','Networking & redundancy']
  for j,label in enumerate(labels):
   x=60+j*398;y=260;d.rounded_rectangle((x,y,x+360,y+140),radius=13,fill=B,outline=G if j==1 else C,width=2)
   d.text((x+20,y+20),f'{j+1:02}  /  FUNCTION',font=F(18,1),fill=G)
   for k,t in enumerate(wrap(d,label,F(27,1),320)):d.text((x+20,y+65+k*30),t,font=F(27,1),fill=L)
   if j<2:d.line((x+363,y+70,x+393,y+70),fill=G,width=4);d.polygon([(x+393,y+70),(x+382,y+64),(x+382,y+76)],fill=G)
  d.text((640,475),'Proposed interfaces • final equipment and performance subject to verification',font=F(20),fill=M,anchor='mt')
 d.rectangle((0,552,W,H),fill='#07131e');d.line((60,552,1220,552),fill=C,width=2)
 for j,t in enumerate(wrap(d,spoken,F(24),1155)):d.text((60,569+j*30),t,font=F(24),fill=L)
 d.text((60,692),'CONCEPTUAL PRESENTATION  /  NOT A FABRICATION OR CERTIFICATION RELEASE',font=F(13),fill=M);d.text((1220,692),f'{i+1:02} / 05',font=F(13,1),fill=G,anchor='ra');return im
def run(c):s.run(c,check=True,stdout=s.DEVNULL,stderr=s.DEVNULL)
def ts(t):
 x=round(t*1000);return f'{x//3600000:02}:{x//60000%60:02}:{x//1000%60:02}.{x%1000:03}'
# Approved Roderic narration, captured once on the free plan.
# Scene boundaries are at the measured pauses between the five script paragraphs.
# Keep the entire continuous speech master; never synthesize a fallback voice.
A=O/'trinity-eight-trailers-narration.flac'
if not A.is_file(): raise SystemExit('Approved narration master is required')
cuts=[0,13.425,26.273,44.192,58.163,83.123492]
with tempfile.TemporaryDirectory() as tmp:
 p=pathlib.Path(tmp);parts=[];vtt=['WEBVTT','']
 for i,a in enumerate(S):
  png=p/f'{i}.png';mp4=p/f'{i}.mp4';im=frame(a,i);im.save(png)
  if i==0:im.save(O/'trinity-eight-trailers-poster.png')
  start=round(cuts[i]*24);end=round(cuts[i+1]*24);frames=end-start;dur=frames/24
  run(['ffmpeg','-y','-loop','1','-framerate','24','-i',str(png),'-frames:v',str(frames),'-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-vf',f'fade=t=in:st=0:d=0.15,fade=t=out:st={dur-.2:.3f}:d=0.2','-an','-threads','2',str(mp4)])
  parts.append(mp4);vtt.extend([f'{ts(cuts[i])} --> {ts(cuts[i+1])}',a[2],''])
 (p/'list').write_text(''.join(f"file '{x}'\n" for x in parts))
 run(['ffmpeg','-y','-f','concat','-safe','0','-i',str(p/'list'),'-i',str(A),'-map','0:v:0','-map','1:a:0','-c:v','copy','-af','volume=-2dB','-c:a','aac','-b:a','160k','-ar','48000','-movflags','+faststart','-shortest',str(O/'trinity-eight-trailers.mp4')])
 (O/'trinity-eight-trailers.vtt').write_text('\n'.join(vtt));print('Approved Roderic narration:',cuts[-1],'seconds')
