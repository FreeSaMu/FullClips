import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {randomUUID} from 'node:crypto';
import {CACHE} from '../server/config.mjs';import {validateOptions} from '../server/options.mjs';import {videoFilters,SETTING_KEYS} from '../server/render.mjs';import {VtuberLibrary,inspectVtuberImage,talkingWindows,vtuberFilters} from '../server/vtuber.mjs';
import {createApp} from '../server/app.mjs';import {JobStore} from '../server/jobs.mjs';import {YouTubeClient} from '../server/youtube.mjs';import {run,probe,filterScriptArgs} from '../server/process.mjs';

const tmp=name=>{fs.mkdirSync(CACHE,{recursive:true});return fs.mkdtempSync(path.join(CACHE,`${name}-`));};
function pngBytes(w=64,h=64){
 const b=Buffer.alloc(33);Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(b);
 b.writeUInt32BE(13,8);b.write('IHDR',12);b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b;
}

test('vtuber library: validates PNG/WebP, persists 1 or 2 poses, updates and removes safely',t=>{
 const dir=tmp('vt-lib');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const lib=new VtuberLibrary(dir);
 const up=(name,buf)=>{const p=path.join(dir,`${randomUUID()}-${name}`);fs.writeFileSync(p,buf);return {path:p,originalname:name};};
 assert.throws(()=>lib.accept({name:'Bad',files:{idle:[up('fake.png',Buffer.from('not a png'))]}}),/PNG o WebP/);
 const one=lib.accept({name:'FreeSaMu Bot',defaultPosition:'top-left',defaultScale:.4,defaultBounce:'subtle',mirror:true,files:{idle:[up('idle.png',pngBytes(120,160))]}});
 assert.equal(one.name,'FreeSaMu Bot');assert.equal(one.defaultPosition,'top-left');assert.equal(one.defaultScale,.4);assert.equal(one.mirror,true);
 assert.ok(fs.existsSync(lib.file(one.id,'idle')));assert.equal(lib.file(one.id,'talk'),null);
 assert.equal(lib.file('../x','idle'),null);
 const two=lib.update(one.id,{name:'FreeSaMu V2',files:{talk:[up('talk.png',pngBytes(120,160))]}});
 assert.equal(two.name,'FreeSaMu V2');assert.ok(lib.file(two.id,'talk'));
 const removedTalk=lib.update(one.id,{removeTalk:true});
 assert.equal(removedTalk.talkUrl,null);assert.equal(lib.file(one.id,'talk'),null);
 lib.remove(one.id);assert.deepEqual(lib.list(),[]);
});

test('vtuber options & FFmpeg graph: validates settings, merges bursts and builds 1-pose and 2-pose graphs',()=>{
 const o=validateOptions({vtuberId:'abc_123',vtuberPosition:'top-right',vtuberScale:.28,vtuberBounce:'subtle',vtuberMirror:true});
 assert.equal(o.vtuberId,'abc_123');assert.equal(o.vtuberPosition,'top-right');assert.equal(o.vtuberScale,.28);assert.equal(o.vtuberMirror,true);
 for(const k of ['vtuberId','vtuberPosition','vtuberScale','vtuberBounce','vtuberMirror'])assert.ok(SETTING_KEYS.includes(k));
 for(const bad of [{vtuberId:'../bad'},{vtuberPosition:'center'},{vtuberScale:.9},{vtuberBounce:'extreme'},{vtuberMirror:'yes'}])assert.throws(()=>validateOptions(bad));
 const wins=talkingWindows([{start:.2,end:.5,text:'hola'},{start:.58,end:.9,text:'mundo'},{start:2.1,end:2.4,text:'ya'}],4,{beats:[1.4],gap:.18});
 assert.deepEqual(wins,[[0.2,0.96],[1.4,1.8],[2.1,2.46]]);
 const twoPose=vtuberFilters({idleIndex:1,talkIndex:2,width:1080,height:1920,position:'bottom-left',scale:.3,bounce:'lively',mirror:true,windows:wins}).join('\n');
 assert.match(twoPose,/hflip/);assert.match(twoPose,/enable='not\(between\(t,0\.200,0\.960\)/);assert.match(twoPose,/\[vt_bg\]\[vt_talk\]overlay=x=38:/);assert.match(twoPose,/eval=frame/);
 const plain=videoFilters(validateOptions({}),{}).filters.join('\n');
 const withVt=videoFilters(validateOptions({vtuberId:'a1'}),{vtuber:{idleIndex:1,talkIndex:null,windows:wins}}).filters.join('\n');
 assert.doesNotMatch(plain,/vt_idle/);assert.match(withVt,/\[vbase\]\[vt_idle\]overlay=/);assert.match(withVt,/\[vvt\]ass=filename=/);
});

test('vtuber API routes: upload, list, serve PNG, update and delete',async t=>{
 const store=new JobStore(tmp('vt-api'));t.after(()=>fs.rmSync(store.root,{recursive:true,force:true}));
 const app=createApp({store,queue:{isBusy:()=>false,enqueue(){},cancel(){}},youtube:new YouTubeClient({folder:path.join(store.root,'yt')})});
 const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});t.after(()=>new Promise(r=>server.close(r)));
 const base=`http://127.0.0.1:${server.address().port}`;
 const form=new FormData();
 form.append('name','Neko');
 form.append('defaultPosition','bottom-right');
 form.append('defaultScale','0.35');
 form.append('idle',new Blob([pngBytes(96,96)],{type:'image/png'}),'idle.png');
 form.append('talk',new Blob([pngBytes(96,96)],{type:'image/png'}),'talk.png');
 const created=await (await fetch(`${base}/api/vtubers`,{method:'POST',body:form})).json();
 assert.equal(created.name,'Neko');assert.ok(created.idleUrl&&created.talkUrl);
 const list=await (await fetch(`${base}/api/vtubers`)).json();
 assert.equal(list.length,1);assert.equal(list[0].id,created.id);
 const imgRes=await fetch(`${base}${created.idleUrl}`);assert.equal(imgRes.status,200);assert.match(imgRes.headers.get('content-type')||'',/image\/png/);
 const patched=await (await fetch(`${base}/api/vtubers/${created.id}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Neko Pro',defaultPosition:'top-left'})})).json();
 assert.equal(patched.name,'Neko Pro');assert.equal(patched.defaultPosition,'top-left');
 const del=await fetch(`${base}/api/vtubers/${created.id}`,{method:'DELETE'});assert.equal(del.status,200);
 assert.deepEqual(await (await fetch(`${base}/api/vtubers`)).json(),[]);
});

test('vtuber FFmpeg real render: composites 2 transparent PNG poses with bounce over a clip',async t=>{
 const dir=tmp('vt-ffmpeg');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const idle=path.join(dir,'idle.png'),talk=path.join(dir,'talk.png'),bg=path.join(dir,'bg.mp4'),out=path.join(dir,'out.mp4');
 await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=0x111111@0.0:s=160x160,format=rgba,drawbox=x=20:y=20:w=120:h=120:color=0xff3b3bff:t=fill','-frames:v','1',idle]);
 await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=0x111111@0.0:s=160x160,format=rgba,drawbox=x=20:y=20:w=120:h=120:color=0xffe36cff:t=fill','-frames:v','1',talk]);
 await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=0x1f3b5c:s=1280x720:r=30:d=2','-f','lavfi','-i','sine=frequency=220:sample_rate=48000:d=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',bg]);
 const wins=talkingWindows([{start:.3,end:.9,text:'hola'},{start:1.2,end:1.7,text:'clip'}],2);
 const filters=['[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1[vbase]',...vtuberFilters({base:'vbase',out:'v',idleIndex:1,talkIndex:2,width:1080,height:1920,position:'bottom-right',scale:.32,bounce:'lively',mirror:true,windows:wins,duration:2}),'[v]format=yuv420p[vout]'].join(';\n');
 const script=path.join(dir,'graph.ffscript');fs.writeFileSync(script,filters);
 await run('ffmpeg',['-v','error','-y','-i',bg,'-i',idle,'-i',talk,...await filterScriptArgs(script),'-map','[vout]','-map','0:a','-t','2','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-c:a','copy',out]);
 const meta=await probe(out);
 assert.equal(meta.width,1080);assert.equal(meta.height,1920);assert.ok(meta.duration>=1.8);
});
