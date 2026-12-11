const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const MAX_BYTES = Number(process.env.MAX_DOWNLOAD_MB || 60) * 1024 * 1024;

function validUrl(raw) {
  try {
    const u = new URL(raw);
    return ['http:', 'https:'].includes(u.protocol) &&
      !u.username && !u.password &&
      !['localhost','127.0.0.1','::1'].includes(u.hostname.toLowerCase()) &&
      !u.hostname.endsWith('.local');
  } catch { return false; }
}
function downloadMedia(url, mode='video') {
  return new Promise((resolve, reject) => {
    if (!validUrl(url)) return reject(new Error('الرابط غير صالح أو غير مسموح.'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darkkin-'));
    const output = path.join(dir, '%(title).60s-%(id)s.%(ext)s');
    const args = ['--no-playlist','--no-warnings','--restrict-filenames',
      '--max-filesize',String(MAX_BYTES),'--socket-timeout','20','--retries','1','-o',output];
    if (mode === 'audio') args.push('-x','--audio-format','mp3','--audio-quality','5');
    else args.push('-f','bv*[height<=720]+ba/b[height<=720]/b','--merge-output-format','mp4');
    args.push(url);
    const child = spawn('yt-dlp', args, {stdio:['ignore','ignore','pipe']});
    let err = '';
    child.stderr.on('data', d => { err += d.toString(); if (err.length > 4000) err=err.slice(-4000); });
    const timer=setTimeout(()=>child.kill('SIGKILL'),180000);
    child.on('error',()=>{clearTimeout(timer);fs.rmSync(dir,{recursive:true,force:true});reject(new Error('أداة التنزيل غير مثبتة على الاستضافة.'));});
    child.on('close',code=>{
      clearTimeout(timer);
      if(code!==0){fs.rmSync(dir,{recursive:true,force:true});return reject(new Error('فشل التنزيل. استخدم رابطًا عامًا لا يحتاج تسجيل دخول ولا يتضمن حماية DRM.'));}
      const files=fs.readdirSync(dir).map(n=>path.join(dir,n)).filter(f=>fs.statSync(f).isFile());
      if(!files.length){fs.rmSync(dir,{recursive:true,force:true});return reject(new Error('لم يتم العثور على ملف قابل للإرسال.'));}
      const file=files[0],size=fs.statSync(file).size;
      if(size>MAX_BYTES){fs.rmSync(dir,{recursive:true,force:true});return reject(new Error('حجم الملف أكبر من الحد المسموح.'));}
      resolve({file,dir,size,name:path.basename(file)});
    });
  });
}
module.exports={downloadMedia};
