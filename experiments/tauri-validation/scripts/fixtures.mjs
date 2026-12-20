// Disposable generated data, not representative proof of all real-world scans.
import fs from 'node:fs';import path from 'node:path';import zlib from 'node:zlib';import crypto from 'node:crypto';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{PNG}=require('pdf-lib/cjs/utils/png.js');
const dir=path.resolve('fixtures/generated');fs.mkdirSync(dir,{recursive:true});
for(const name of ['english.pdf','arabic.pdf','scan.png']) fs.copyFileSync(path.resolve('fixtures',name),path.join(dir,name));
const png=PNG.load(fs.readFileSync(path.join(dir,'scan.png'))),base=png.rgbChannel;
function scan(name,pages,noisy){
 const output=path.join(dir,name),fd=fs.openSync(output,'w'),offsets=[0];let size=0;
 const write=b=>{const data=typeof b==='string'?Buffer.from(b):b;fs.writeSync(fd,data);size+=data.length};
 const obj=(n,body)=>{offsets[n]=size;write(`${n} 0 obj\n`);write(body);write('\nendobj\n')};
 write('%PDF-1.7\n% GENERATED IMAGE-ONLY VALIDATION FIXTURE\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Count ${pages} /Kids [${Array.from({length:pages},(_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
 for(let i=0;i<pages;i++){
  const n=3+i*3;const rgb=Buffer.from(base);let seed=i+1;
  if(noisy)for(let p=0;p<rgb.length;p+=12){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const shade=(seed>>>28)&3;for(let c=0;c<3;c++)rgb[p+c]=Math.max(0,rgb[p+c]-shade);}
  const data=zlib.deflateSync(rgb,{level:1});
  obj(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /XObject << /Scan ${n+1} 0 R >> >> /Contents ${n+2} 0 R >>`);
  offsets[n+1]=size;write(`${n+1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${png.width} /Height ${png.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>\nstream\n`);write(data);write('\nendstream\nendobj\n');
  const commands='q 600 0 0 800 0 0 cm /Scan Do Q';obj(n+2,`<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`);
 }
 const xref=size;write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(const o of offsets.slice(1))write(`${String(o).padStart(10,'0')} 00000 n \n`);write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);fs.closeSync(fd);return {name,pages,bytes:size,imageWidth:png.width,imageHeight:png.height,noisy,sha256:crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex')};
}
const manifest=[scan('scanned.pdf',20,false)];
if(process.argv.includes('--large'))manifest.push(scan('large-scanned.pdf',1000,true));
const wav=Buffer.alloc(44+16000*2*10);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);for(let i=0;i<160000;i++)wav.writeInt16LE(Math.round(1000*Math.sin(2*Math.PI*220*i/16000)),44+i*2);fs.writeFileSync(path.join(dir,'tone.wav'),wav);
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({generated:true,description:'Synthetic Arabic page raster; tone is a test signal, not classical music',files:manifest},null,2));console.log(JSON.stringify(manifest));
