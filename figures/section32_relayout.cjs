const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const source = process.argv[2] || path.join(__dirname, 'section32_process_linear.png');
const out = process.argv[3] || __dirname;
fs.mkdirSync(out, { recursive: true });
const W = 2400, H = 1800;
const groups = [
  {id:'input', src:[16,22,318,592], dst:[65,600]},
  {id:'diagnosis', src:[334,22,464,592], dst:[760,120]},
  {id:'review', src:[805,22,558,592], dst:[700,990]},
  {id:'weights', src:[1370,22,338,592], dst:[1585,600]},
  {id:'output', src:[1710,22,335,592], dst:[1995,600]},
];
const labels = [
  {id:'continue', src:[774,633,123,28], dst:[462,979]},
  {id:'revise', src:[641,711,129,29], dst:[306,1461]},
];
const patch = (a) => ({left:a[0],top:a[1],width:a[2],height:a[3]});
const removedPort = {left:0,top:378,width:36,height:27};

const navy = '#123d6b';
const lines = `
<defs>
 <marker id="solidHead" markerWidth="18" markerHeight="16" refX="15" refY="8" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L18 8 L0 16 Z" fill="${navy}"/></marker>
</defs>
<g fill="none" stroke="${navy}" stroke-linecap="round" stroke-linejoin="round">
 <!-- Reconnect existing arrow fragments at the translated group boundaries. -->
 <path id="input_to_diagnosis" d="M383 886 C500 886 555 406 760 406" stroke-width="3"/>
 <!-- Clockwise forward arc, entering the review group from its right edge. -->
 <path id="clockwise_forward" d="M1224 511 C1530 600 1510 1055 1258 1200" stroke-width="5" marker-end="url(#solidHead)"/>
 <!-- The termination diamond's existing right port feeds the external output. -->
 <path id="finished_to_weights" d="M1258 1471 C1415 1471 1500 1255 1585 1081" stroke-width="3"/>
 <path id="weights_to_output" d="M1923 919 L1995 919" stroke-width="3"/>
 <!-- Closed-loop return is confined to the central ellipse. -->
 <path id="continue_review" d="M1165 1582 C1165 1740 540 1775 505 1390 C480 1110 520 790 710 760 C810 745 832 770 832 712" stroke-width="3" stroke-dasharray="12 8"/>
 <!-- Verified feedback has a different origin and returns only to AI input. -->
 <path id="verified_feedback" d="M929 1582 C900 1640 310 1510 145 1350 C110 1290 145 1250 145 1192" stroke-width="3" stroke-dasharray="12 8"/>
</g>
<!-- An unconnected crossing, kept separate by a small connector-only gap. -->
<defs><clipPath id="feedbackBridge"><circle cx="560.3" cy="1540.7" r="13"/></clipPath></defs>
<circle cx="560.3" cy="1540.7" r="10" fill="white"/>
<g fill="none" stroke="${navy}" stroke-linecap="round" clip-path="url(#feedbackBridge)">
 <path d="M929 1582 C900 1640 310 1510 145 1350 C110 1290 145 1250 145 1192" stroke-width="3" stroke-dasharray="12 8"/>
</g>`;

(async()=>{
 const original = fs.readFileSync(source);
 const tiles=[];
 for(const g of groups){
   let buf=await sharp(original).extract(patch(g.src)).png().toBuffer();
   if(g.id==='review'){
     // Only the obsolete external incoming arrow port is removed. All icons,
     // labels, internal arrows, and diagram content remain untouched.
     const white=await sharp({create:{width:36,height:27,channels:3,background:'#ffffff'}}).png().toBuffer();
     const frameStrip=await sharp(original).extract({left:805,top:346,width:12,height:27}).png().toBuffer();
     buf=await sharp(buf).composite([
       {input:white,left:removedPort.left,top:removedPort.top},
       {input:frameStrip,left:0,top:378},
     ]).png().toBuffer();
   }
   tiles.push({...g,buffer:buf});
 }
 for(const g of labels){
   const buf=await sharp(original).extract(patch(g.src)).png().toBuffer();
   tiles.push({...g,buffer:buf});
 }
 const overlay=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="white"/>${lines}</svg>`;
 const base=await sharp(Buffer.from(overlay)).png().toBuffer();
 const result=await sharp(base).composite(tiles.map(g=>({input:g.buffer,left:g.dst[0],top:g.dst[1]}))).png().toBuffer();
 fs.writeFileSync(path.join(out,'section32_process_ring.png'),result);

 const images=tiles.map(g=>`<image id="component_${g.id}" x="${g.dst[0]}" y="${g.dst[1]}" width="${g.src[2]}" height="${g.src[3]}" href="data:image/png;base64,${g.buffer.toString('base64')}"/>`).join('\n');
 fs.writeFileSync(path.join(out,'section32_process_ring_layout.svg'),`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>第3.2节：环形迭代布局</title><desc>原图组件按原尺寸平移；只有外围连接线重新布局。组件为内嵌PNG，不是重新描绘的矢量图标。</desc><rect width="100%" height="100%" fill="white"/>${lines}${images}</svg>`);

 const audit={canvas:[W,H],scale:1,source:'section32_process_linear.png',source_sha256:require('crypto').createHash('sha256').update(original).digest('hex'),groups:[],labels:[],changed_only:'peripheral connectors; obsolete review input port',removed_port_in_review:removedPort};
 let checked=0;
 for(const g of [...groups,...labels]){
   const a=await sharp(original).extract(patch(g.src)).removeAlpha().raw().toBuffer();
   const b=await sharp(result).extract({left:g.dst[0],top:g.dst[1],width:g.src[2],height:g.src[3]}).removeAlpha().raw().toBuffer();
   let changed=0, retained=0;
   for(let y=0;y<g.src[3];y++)for(let x=0;x<g.src[2];x++){
     if(g.id==='review' && x<36 && y>=378 && y<405)continue;
     const i=(y*g.src[2]+x)*3;
     retained++;
     if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])changed++;
   }
   if(changed)throw new Error(`${g.id}: ${changed} protected pixels changed`);
   checked+=retained;
   const item={id:g.id,source_rectangle:g.src,destination:g.dst,protected_pixels:retained,changed_protected_pixels:changed};
   (groups.some(k=>k.id===g.id)?audit.groups:audit.labels).push(item);
 }
 audit.total_protected_pixels=checked;
 audit.verdict='PASS';
 fs.writeFileSync(path.join(out,'section32_process_ring_audit.json'),JSON.stringify(audit,null,2));
 console.log(JSON.stringify({canvas:[W,H],protected_pixels_checked:checked,changed_protected_pixels:0,outputs:['section32_process_ring.png','section32_process_ring_layout.svg','section32_process_ring_audit.json']},null,2));
})();
