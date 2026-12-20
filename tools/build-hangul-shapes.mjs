// Rebuild with: npm install harfbuzzjs
// node tools/build-hangul-shapes.mjs /path/to/NotoSansKR.ttf hangul-shapes.js
// The input is Google Fonts' variable Noto Sans KR (weight 800).
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hb = await import(process.env.HARFBUZZ_MODULE
  ? pathToFileURL(resolve(process.env.HARFBUZZ_MODULE)).href : 'harfbuzzjs');
const [, , input, output] = process.argv;
if (!input || !output) throw new Error('Provide the NotoSansKR.ttf input and output JS paths.');
const fontData = fs.readFileSync(input);

// Read the font's BMP character map. Only conjoining jamo are needed here.
let cmap;
for (let n=fontData.readUInt16BE(4), p=12, i=0; i<n; i++, p+=16) {
  if (fontData.toString('ascii',p,p+4)==='cmap') { cmap=fontData.readUInt32BE(p+8); break; }
}
if (cmap===undefined) throw new Error('Missing cmap.');
let sub;
for (let n=fontData.readUInt16BE(cmap+2), p=cmap+4, i=0; i<n; i++, p+=8) {
  const q=cmap+fontData.readUInt32BE(p+4);
  if (fontData.readUInt16BE(q)===4 && (fontData.readUInt16BE(p)===3 || sub===undefined)) sub=q;
}
if (sub===undefined) throw new Error('Missing BMP cmap.');
const u16=p=>fontData.readUInt16BE(p), i16=p=>fontData.readInt16BE(p);
function nominal(c) {
  const n=u16(sub+6)/2, ends=sub+14, starts=ends+2*n+2, deltas=starts+2*n, ranges=deltas+2*n;
  for (let i=0; i<n; i++) {
    if (c>u16(ends+2*i) || c<u16(starts+2*i)) continue;
    const delta=i16(deltas+2*i), r=u16(ranges+2*i);
    return r ? (u16(ranges+2*i+r+2*(c-u16(starts+2*i)))+delta)&65535 : (c+delta)&65535;
  }
  return 0;
}
const entries=[];
for (let c=0x1100; c<=0x11ff; c++) { const g=nominal(c); if (g) entries.push([c,g]); }
// Use a temporary cmap with no precomposed syllables, so HarfBuzz returns the
// contextual leading, vowel and trailing glyphs separately.
const map=Buffer.alloc(16+12*entries.length);
map.writeUInt16BE(12,0); map.writeUInt32BE(map.length,4); map.writeUInt32BE(entries.length,12);
entries.forEach(([c,g],i)=>{const p=16+12*i;map.writeUInt32BE(c,p);map.writeUInt32BE(c,p+4);map.writeUInt32BE(g,p+8);});
const newCmap=Buffer.alloc(12+map.length);
newCmap.writeUInt16BE(1,2); newCmap.writeUInt16BE(3,4); newCmap.writeUInt16BE(10,6); newCmap.writeUInt32BE(12,8); map.copy(newCmap,12);
const start=(fontData.length+3)&~3, patched=Buffer.alloc(start+newCmap.length);
fontData.copy(patched); newCmap.copy(patched,start);
for (let n=fontData.readUInt16BE(4), p=12, i=0; i<n; i++, p+=16) {
  if (fontData.toString('ascii',p,p+4)==='cmap') {
    patched.writeUInt32BE(start,p+8); patched.writeUInt32BE(newCmap.length,p+12); break;
  }
}
const font=new hb.Font(new hb.Face(new hb.Blob(patched.buffer.slice(patched.byteOffset,patched.byteOffset+patched.byteLength))));
font.setVariations([new hb.Variation('wght',800)]);
const leading=[...'ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄋᄌᄍᄎᄏᄐᄑᄒ'];
const vowels=Array.from({length:21},(_,i)=>String.fromCodePoint(0x1161+i));
const tails=['',...Array.from({length:27},(_,i)=>String.fromCodePoint(0x11a8+i))];

// In this font, compound vowels have separate contours for their horizontal
// and vertical parts. These boundaries are in the font's 920-unit advance.
const vowelCuts=new Map([[9,635],[10,550],[11,650],[14,500],[15,440],[16,665],[19,660]]);
const doubleTails=new Set([3,5,6,9,10,11,12,13,14,15,18]);
const pathCache=new Map();
function contours(glyph, offset) {
  const key=glyph+':'+offset;
  if (pathCache.has(key)) return pathCache.get(key);
  const source=font.glyphToPath(glyph), pieces=source.match(/M[^M]*/g)||[];
  if (!pieces.length) throw new Error('Empty glyph '+glyph);
  const result=pieces.map(piece=>{
    let coordinate=0, minX=Infinity;
    const path=piece.replace(/-?\d+(?:\.\d+)?/g, token=>{
      const n=Number(token), x=(coordinate++%2)===0, value=Math.round(n+(x?offset:0));
      if (x) minX=Math.min(minX,value);
      return String(value);
    });
    return {path,minX};
  });
  pathCache.set(key,result); return result;
}
function full(glyph,offset) { return contours(glyph,offset).map(c=>c.path).join(''); }
function split(glyph,cut) {
  const parts=contours(glyph,920), a=parts.filter(c=>c.minX<cut), b=parts.filter(c=>c.minX>=cut);
  if (!a.length || !b.length) throw new Error('Cannot split glyph '+glyph+' at '+cut);
  return [a.map(c=>c.path).join(''),b.map(c=>c.path).join('')];
}
const paths=[''], pathIds=new Map([['',0]]), indices=Buffer.alloc(11172*10);
function id(path) {
  if (!pathIds.has(path)) { pathIds.set(path,paths.length); paths.push(path); }
  const n=pathIds.get(path);
  if (n>65535) throw new Error('Too many paths.');
  return n;
}
for (let cp=0xac00; cp<=0xd7a3; cp++) {
  const n=cp-0xac00, v=Math.floor(n/28)%21, t=n%28, l=Math.floor(n/588);
  const buffer=new hb.Buffer(); buffer.addText(leading[l]+vowels[v]+tails[t]);
  buffer.guessSegmentProperties(); hb.shape(font,buffer);
  const glyphs=buffer.getGlyphInfos().map(g=>g.codepoint), pos=buffer.getGlyphPositions();
  if (glyphs.length!==(t?3:2) || pos.some((p,i)=>p.xAdvance!==(i?0:920) || p.yAdvance || p.xOffset || p.yOffset)) {
    throw new Error('Unexpected shaping for '+String.fromCodePoint(cp));
  }
  const vp=vowelCuts.has(v)?split(glyphs[1],vowelCuts.get(v)):[full(glyphs[1],920),''];
  const tp=!t?['','']:doubleTails.has(t)?split(glyphs[2],400):[full(glyphs[2],920),''];
  [full(glyphs[0],0),...vp,...tp].forEach((path,i)=>indices.writeUInt16LE(id(path),n*10+i*2));
}
const source='// Hangul component outlines derived from Noto Sans KR, SIL OFL 1.1. See OFL-NotoSansKR.txt.\n'+
  'const HANGUL_SHAPES = {paths:'+JSON.stringify(paths)+',indices:'+JSON.stringify(indices.toString('base64'))+'};\n';
fs.writeFileSync(output,source);
console.log('Generated 11,172 syllables, '+(paths.length-1)+' component paths, '+Buffer.byteLength(source)+' bytes.');
