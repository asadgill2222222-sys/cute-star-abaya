import path from 'node:path';
import {chromium} from 'playwright-core';
import {writeFile} from 'node:fs/promises';

import {serve, pages, root, decodeHero, executablePath} from './server.mjs';

const {server, origin} = await serve();
const rows = [];
let browser;
try {
  browser = await chromium.launch({timeout:1800000,executablePath, args:['--no-sandbox']});
  for (const route of pages) {
    for (const width of [360,390,430,768,1280,1440,1920]) {
      const height = ({768:1024,1280:800,1440:900,1920:1080})[width] || 844;
      const page = await browser.newPage({viewport:{width,height}, reducedMotion:'reduce'});
      await page.goto(origin+'/'+route);
      await page.evaluate(decodeHero);
      const clip = await page.evaluate(() => {
        for (const el of document.querySelectorAll('.hero,.hero picture,.hero img')) {
          const s=getComputedStyle(el);
          if (s.filter!=='none'||s.opacity!=='1'||s.mixBlendMode!=='normal') throw Error('Image compositing on '+el.tagName);
        }
        const y=Math.ceil(document.querySelector('header').getBoundingClientRect().bottom);
        return {x:0,y,width:innerWidth,height:Math.floor(document.querySelector('.hero-copy').getBoundingClientRect().top)-y};
      });
      if (clip.height < 200 || clip.y>80) throw Error('Insufficient clear area');
      const render=await page.screenshot({clip});
      // Repaint just the decoded image at the same crop, without any overlays.
      await page.evaluate(async () => {
        const hero = document.querySelector('.hero img');
        const original = new Image();
        original.src = hero.currentSrc;
        await original.decode();
        const style = getComputedStyle(hero);
        const bounds = hero.getBoundingClientRect();
        Object.assign(original.style, {
          width:bounds.width+'px', height:bounds.height+'px',
          objectFit:style.objectFit, objectPosition:style.objectPosition
        });
        document.body.replaceChildren(original);
      });
      const original=await page.screenshot({clip});
      const [actual,expected]=await page.evaluate(async ({render,original}) => {
        const linear=Float64Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
        async function measure(source) {
          const img = new Image();
          img.src='data:image/png;base64,'+source;
          await img.decode();
          const canvas=document.createElement('canvas');
          canvas.width=img.width;
          canvas.height=img.height;
          const ctx=canvas.getContext('2d');
          ctx.drawImage(img,0,0);
          const data=ctx.getImageData(0,0,img.width,img.height).data;
          let sum=0;
          for(let i=0;i<data.length;i+=4) sum+=.2126*linear[data[i]]+.7152*linear[data[i+1]]+.0722*linear[data[i+2]];
          return {pixels:new Uint32Array(data.buffer),mean:sum/(data.length/4)};
        }
        const a=await measure(render);
        const b=await measure(original);
        if(a.pixels.length!==b.pixels.length || a.pixels.some((v,i)=>v!==b.pixels[i]))
          throw Error('Cover pixels differ in the clear band');
        return [a.mean,b.mean];
      }, {render:render.toString('base64'),original:original.toString('base64')});
      if(!(expected>0)) throw Error('Empty reference band');
      rows.push([route,width,clip.y,clip.y+clip.height,actual,expected,Math.abs(actual-expected)/expected*100]);
      await page.close();
    }
    console.log('Brightness measured',route);
  }
} finally {await browser?.close();server.close();}
const worst=rows.reduce((a,b)=>a[6]>b[6]?a:b);
const summary='Maximum mean luminance difference '+worst[6].toFixed(3)+'% ('+worst[0]+', '+worst[1]+'px).';
await writeFile(path.join(root, 'hero-brightness.md'),['# Hero brightness','',summary,'','Each decoded cover was checked against the active responsive WebP preload. Full-width band from header bottom to copy top, excluding the navbar and lower copy gradient. Linear sRGB relative luminance. Reference shows the same decoded photo and crop in isolation. Hero, picture and image computed styles verified at opacity 1, filter none and normal blending.','','| Page | Width | Start y | End y (exclusive) | Render | Reference | Difference % |','|---|---:|---:|---:|---:|---:|---:|',...rows.map(r=>'| '+r.map((v,i)=>i>=4?v.toFixed(5):v).join(' | ')+' |'),''].join('\n'));
console.log(summary);
if(worst[6]!==0) process.exitCode=1;
