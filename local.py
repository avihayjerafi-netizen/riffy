import re, subprocess, tempfile, webbrowser, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs
from pathlib import Path
import imageio_ffmpeg,yt_dlp
def video_id(url):
    u=urlsplit(url)
    if u.scheme!='https' or u.hostname not in ['www.youtube.com','youtube.com','music.youtube.com','m.youtube.com','youtu.be']: raise ValueError()
    k=u.path.strip('/').split('/')[-1] if u.hostname=='youtu.be' or u.path.startswith(('/shorts/','/embed/')) else parse_qs(u.query).get('v',[''])[0]
    if not re.fullmatch('[a-zA-Z0-9_-]{11}',k): raise ValueError()
    return k

def convert(src):
    return subprocess.check_output([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-nostdin','-i',str(src),'-vn','-t','720','-ac','1','-ar','44100','-f','mp3','-b:a','160k','pipe:1'],timeout=120)
def audio(k):
    with tempfile.TemporaryDirectory() as tmp:
        cfg=dict(format='bestaudio/best',noplaylist=True,outtmpl=tmp+'/song.%(ext)s',max_filesize=120000000,socket_timeout=18,retries=1,quiet=True,match_filter=yt_dlp.utils.match_filter_func('duration <= 720 & !is_live'))
        with yt_dlp.YoutubeDL(cfg) as dl:
            dl.download(['https://www.youtube.com/watch?v='+k])
        return convert(next(Path(tmp).glob('song.*')))
class Handler(BaseHTTPRequestHandler):
    def reply(self,data,mime):
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path!='/' or self.headers.get('Host')!=host: return self.send_error(404)
        self.reply((Path(__file__).parent/'index.html').read_bytes(),'text/html; charset=utf-8')
    def do_POST(self):
        if self.path!='/audio' or self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host or self.headers.get('X-Solo')!='1': return self.send_error(403)
        try:
            length=int(self.headers['Content-Length'])
            if not 0<length<3000:raise ValueError()
            data=audio(video_id(self.rfile.read(length).decode()))
        except Exception as e:
            print(e)
            return self.send_error(422)
        self.reply(data,'audio/mpeg')
if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    host='127.0.0.1:'+str(server.server_port)
    print('Open http://'+host+' in Chrome or Edge. Close this window to stop.',flush=True)
    webbrowser.open('http://'+host)
    server.serve_forever()
