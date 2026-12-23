"""Timestamped screencast + chapter labels and caption band. FFmpeg with libass, libx264.
Use --model to synthesize local Mandarin narration. No remote speech APIs.
"""
from pathlib import Path
import subprocess as sp, os, json, argparse, wave, math, hashlib, re
HERE=Path(__file__).resolve().parent
chapters=[(0,'课程目录'),(29,'文件与目录操作'),(75,'进程与线程'),(115,'线程同步和进程间通信'),(199,'综合与扩展'),(344,'学习记录与验证')]
def clock(t):
    n=round(t*1000)
    return f'{n//3600000:02}:{n//60000%60:02}:{n//1000%60:02},{n%1000:03}'
def assclock(t):return clock(t)[1:-1].replace(',','.')
def cn(n):
    words='零一二三四五六七八九'
    return words[n] if n<10 else ('十'+(words[n%10] if n%10 else '') if n<20 else str(n))
def lines(m):
    g=m['good']; b=m['bad']
    assert g['target']==m['reader']['target'] and m['pipe'] in (1,2)
    confirmed=m['reader']['confirmed']
    values=dict(position=cn(m['pipe']),good=g['fd'],goodcn=cn(g['fd']),bad=b['fd'],badcn=cn(b['fd']),
                pid=m['controller'],target=g['target'],
                sample='这一轮，系统调用号、读端 FD 和睡眠状态共同确认了阻塞读取。' if confirmed else '本轮读端存在，但采样没有直接确认阻塞。接下来用修复结果核对。',
                spoken='这一轮，系统调用号、读端编号和睡眠状态，共同确认了阻塞读取。' if confirmed else '本轮读端存在，但采样没有直接确认阻塞。接下来用修复结果核对。')
    raw=[line.format(**values).split('|') for line in (HERE/'voice.txt').read_text(encoding='utf8').splitlines() if line.strip()]
    for i,row in enumerate(raw):
        start=float(row[0]);end=(float(raw[i+1][0]) if i+1<len(raw) else 360)-.12
        yield start,end,row[1],row[-1]
def captions(out,m,items):
    srt='';copy=['# MiniOS Lab · 六分钟中文讲解稿','',
        '上海应用技术大学　·　OS 应用开发　·　Linux 课后实验与故障诊断','',
        f"本次录制使用 {m['url']}，控制进程 PID {m['controller']}。下列 FD 仅适用于这次录屏。重新录制时请根据现场重新生成字幕和讲稿。",'']
    ass="""[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Noto Sans CJK SC,43,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,4,310,20,0,1
Style: Part,Noto Sans CJK SC,33,&H00C4EFA2,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,4,32,20,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    for i,(t,name) in enumerate(chapters):
        end=chapters[i+1][0] if i+1<len(chapters) else 360
        ass+=f'Dialogue: 0,{assclock(t)},{assclock(end)},Part,,0,0,0,,{{\\pos(30,1030)}}{i+1:02}  {name}\n'
    last=None
    for i,(a,b,txt,spoken) in enumerate(items):
        part=next(x for x in reversed(chapters) if a>=x[0])
        if part!=last:
            copy.extend(['## '+clock(part[0])[3:8]+'　'+part[1],'']);last=part
        copy.extend(['**'+clock(a)[3:8]+'**　'+txt,''])
        srt+=f'{i+1}\n{clock(a)} --> {clock(b)}\n{txt}\n\n'
        ass+=f'Dialogue: 1,{assclock(a)},{assclock(b)},Caption,,0,0,0,,{{\\pos(312,1030)}}{txt}\n'
    (out/'MiniOS-Lab.srt').write_text(srt,encoding='utf8')
    (out/'MiniOS-Lab-Narration.md').write_text('\n'.join(copy),encoding='utf8')
    (out/'overlay.ass').write_text(ass,encoding='utf8')
def narrate(out,model,items,cache):
    import sherpa_onnx as so
    import numpy as np
    d=model.resolve()
    cfg=so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(vits=so.OfflineTtsVitsModelConfig(
        model=str(d/'model.onnx'),tokens=str(d/'tokens.txt'),lexicon=str(d/'lexicon.txt'),dict_dir=str(d/'dict')),num_threads=3))
    voice=so.OfflineTts(cfg)
    cache.mkdir(parents=True,exist_ok=True)
    sr=44100; buf=np.zeros(sr*360,dtype=np.float32)
    for i,(a,b,txt,spoken) in enumerate(items):
        n=round((b-a-.08)*sr)
        key=hashlib.sha256(('melo-v1-1.0'+spoken).encode()).hexdigest()[:24]
        f=cache/(key+'.npy')
        if not f.exists():
            sample=voice.generate(spoken,speed=1.)
            assert sample.sample_rate==sr
            x=np.array(sample.samples,dtype=np.float32)
            idx=np.nonzero(abs(x)>.001)[0]
            assert len(idx),spoken
            x=x[max(0,idx[0]-2400):idx[-1]+4000]
            np.save(f,x)
        x=np.load(f)
        speed=max(1.,len(x)/n*1.015)
        print(i+1,round(len(x)/sr,2),round(speed,3),txt,flush=True)
        if speed>1:
            data=sp.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','pipe:0',
                         '-af',f'atempo={speed:.5f}','-f','f32le','pipe:1'],input=x.tobytes(),stdout=sp.PIPE,check=True)
            x=np.frombuffer(data.stdout,dtype=np.float32).copy()
        x=x[:n];x[:440]*=np.linspace(0,1,440);x[-640:]*=np.linspace(1,0,640)
        x*=min(.86/np.max(abs(x)),.108/np.sqrt(np.mean(x*x)))
        pos=round(a*sr);buf[pos:pos+len(x)]=x
    with wave.open(str(out/'narration.wav'),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(sr)
        f.writeframes((buf*32767).astype('<i2').tobytes())
def encode(out,with_audio):
    times=json.loads((out/'stamps.json').read_text())
    assert len(times)>100 and times[0]<=.2 and times[-1]>351
    # Quantize absolute timestamps, never sum rounded relative durations.
    frame={max(0,round(t*25)):i for i,t in enumerate(times) if t<359.98}
    ticks=sorted(frame)
    ff=['ffconcat version 1.0']
    for t,following in zip(ticks,ticks[1:]+[9000]):
        ff += [f"file 'frames/{frame[t]:06}.png'",f'duration {(following-t)/25:.3f}']
    ff.append(f"file 'frames/{frame[ticks[-1]]:06}.png'")
    (out/'capture.ffconcat').write_text('\n'.join(ff)+'\n',encoding='utf8')
    args=['ffmpeg','-nostdin','-v','warning','-y','-f','concat','-safe','0','-i','capture.ffconcat']
    if with_audio:args+=['-i','narration.wav','-c:a','aac','-b:a','160k','-ar','48000']
    args+=['-vf','fps=25,pad=1920:1080:0:0:color=0x102F3B,drawbox=x=279:y=1006:w=2:h=52:c=0x456571:t=fill,ass=overlay.ass,format=yuv420p',
       '-c:v','libx264','-threads','6','-crf','16','-preset','veryfast','-t','360',
       '-movflags','+faststart','-metadata','title=MiniOS Lab | Linux 课后实验与管道排错','MiniOS-Lab.mp4']
    sp.run(args,cwd=out,check=True)
if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('dir',type=Path);args.add_argument('--model',type=Path)
    args.add_argument('--cache',type=Path);args.add_argument('--prepare',action='store_true')
    args.add_argument('--wav',action='store_true',help='Use an existing narration.wav from this run')
    a=args.parse_args();out=a.dir.resolve()
    m=json.loads((out/'run.json').read_text())
    items=list(lines(m))
    captions(out,m,items)
    if a.model:narrate(out,a.model,items,a.cache or out/'audio-cache')
    if not a.prepare:
        assert m['completed'] and not m['quick'] and m['elapsed']>=360 and not m['errors']
        encode(out,bool(a.wav or a.model))
