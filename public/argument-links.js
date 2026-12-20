// Optional, client-side reader pilot. All manuscript text stays in the DOM.
(() => {
'use strict';
const stop=new Set('a an the and or is was were be being been not no nor with to we i you it this these those that of in from into on at by for as after before then than across had has have our its all their both each are were found also therefore however next first second showed show shows model models study studies result results data samples'.split(' '));
const terms=s=>new Set((s.toLowerCase().match(/[a-z]+(?:-[a-z]+)*/g)||[]).filter(w=>!stop.has(w)).map(w=>w.replace(/ies$/,'y').replace(/(?<!s)s$/,'')).filter(w=>w.length>2 && !stop.has(w)));
const split=s=>typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(s)].map(x=>x.segment.trim()).filter(Boolean):(s.match(/[^.!?。！？]+(?:[.!?。！？]+|$)/g)||[]).map(x=>x.trim()).filter(Boolean);
const anchor=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const connect=(a,b)=>{
 const shared=[...terms(a)].filter(w=>terms(b).has(w));
 const marker=b.trim().match(/^(however|in contrast|therefore|consequently|instead|next|this|these|those|that)\b/i)?.[0];
 const positive=shared.length>=2 || (shared.length>=1 && !!marker);
 return {positive,shared,marker,why:[shared.length?'重复词：'+shared.slice(0,5).join(', '):'没有共同实词',...(marker?['开头线索：'+marker]:[]),positive?'可复核的承接候选':shared.length?'单个重复词不自动连线':'仅相邻，留作人工判断'].join(' · ')};
};
const node=(tag,cls,txt)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
const css=`
:host{display:block;text-align:left;font:14px/1.55 system-ui,sans-serif;color:#253b32}*{box-sizing:border-box}
button,summary{touch-action:manipulation;cursor:pointer}button{font:inherit;color:#214535;background:#eff6ef;border:1px solid #a9bba9;border-radius:7px;padding:5px 10px;margin:3px 3px 3px 0}button:focus-visible,summary:focus-visible{outline:2px solid #885d20;outline-offset:2px}summary{font-weight:650;color:#285038;padding:9px}
details.main{border:1px solid #becac0;border-radius:11px;background:#fbfdf9;margin:8px 0 18px}
.inner{padding:0 12px 14px}.note,.meta{font-size:12px;color:#4f5f56}.legend{display:flex;gap:12px;flex-wrap:wrap;padding:5px 0}.thin,.wide{display:inline-block;width:22px;border-top:2px solid rgb(24 111 89/.62);margin-right:5px;vertical-align:middle}.wide{border-top:7px solid rgb(114 73 151/.44)}
.plot{position:relative;isolation:isolate}.g{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
h3{font-size:13px;margin:12px 0 4px;padding-left:29px}.sentence{line-height:1.55;margin:4px 0;padding:5px 4px 5px 43px;overflow-wrap:anywhere}.sid{font:600 10px/1.35 system-ui;color:#536657;margin-right:6px}
.proof{margin-top:16px;border-top:1px solid #ced7cc}.entry{border-top:1px solid #e0e6df;padding:6px 1px}.label{font-weight:650}.state{color:#68466f}.why{color:#394e42}.tbl{max-height:300px;overflow:auto}
@media(max-width:430px){.inner{padding:0 7px 10px}.sentence{padding-left:39px}.tbl{max-height:230px}}
`;
class ArgumentLinks extends HTMLElement{
 constructor(){super();this.rt=this.attachShadow({mode:'open'});this.blocks=[];this.over=new Map();this.recheck=0;this.frame=0}
 set paragraphs(data){if(!Array.isArray(data))return;const key=JSON.stringify(data);if(key===this.key)return;const open=!!this.rt.querySelector('details.main')?.open, showProof=!!this.rt.querySelector('details.proof')?.open;this.key=key;this.blocks=data.map(String);this.render(open,showProof)}
 disconnectedCallback(){this.ro?.disconnect();cancelAnimationFrame(this.frame)}
 connectedCallback(){if(!this.rt.firstChild)this.render(false)}
 render(open,showProof=false){this.ro?.disconnect();this.rt.replaceChildren();const style=node('style','',css);this.rt.append(style);
 const details=node('details','main');details.open=open;const sum=node('summary','','阅读线索 · 句与段');details.append(sum);this.rt.append(details);
 const inner=node('div','inner');details.append(inner);
 inner.append(node('p','note','只查看相邻句和段落边界。词语重复和过渡词提示可能的承接，不衡量论证质量，也不是模型注意力；当前词法规则用于英文。段落按本页重排文本分块。'));
 const legend=node('div','legend');for(const [c,t] of [['thin','相邻句承接'],['wide','跨段承接']]){let l=node('span');l.append(node('i',c),document.createTextNode(t));legend.append(l)}inner.append(legend);
 const plot=node('div','plot');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','g');svg.setAttribute('aria-hidden','true');plot.append(svg);inner.append(plot);
 const endpoints=new Map(),edges=[],counts=new Map(),paragraphs=this.blocks.map(split);let prev=null,total=0;
 // Count all page anchors, including duplicates beyond the rendered limit.
 for(const line of paragraphs.flat()){const t=anchor(line);counts.set(t,(counts.get(t)||0)+1);}
 for(let p=0;p<paragraphs.length && total<120;p++){const lines=paragraphs[p];if(!lines.length)continue;const h=node('h3','','段 '+(p+1));plot.append(h);
 for(let i=0;i<lines.length && total<120;i++){total++;const id=(p+1)+'.'+(i+1);const row=node('p','sentence');row.dataset.id=id;row.append(node('span','sid',id), document.createTextNode(lines[i]));plot.append(row);endpoints.set(id,row);
 if(prev){const wide=prev.p!==p, a=anchor(prev.t), b=anchor(lines[i]);
 const unique=counts.get(a)===1 && counts.get(b)===1;
 edges.push({a:prev.id,b:id,wide,k:prev.id+'→'+id,unique,identity:JSON.stringify([wide,a,b]),...connect(prev.t,lines[i])})}prev={t:lines[i],id,p};}}
 const uniqueEdges=new Map(edges.filter(e=>e.unique).map(e=>[e.identity,e.k])), kept=new Map();
 for(const previous of this.over.values()){
   const k=previous.unique&&uniqueEdges.get(previous.identity);
   if(k)kept.set(k,previous); else this.recheck++;
 }
 this.over=kept;
 if(total===120)inner.append(node('p','note','本页预览上限为 120 句；未展开的内容不计入判断。'));
 if(!total)inner.append(node('p','note','没有可展示的本页文本。'));
 const tally=node('p','meta');tally.setAttribute('aria-live','polite');inner.append(tally);
 if(this.recheck){const warning=node('p','note',this.recheck+' 条人工改判待重核：端点变了、重复或不再是同类相邻边；已恢复按规则显示。');warning.setAttribute('role','status');inner.append(warning)}
 const proofs=node('details','proof');proofs.open=showProof;proofs.append(node('summary','','逐条查看依据或改判'));let list=node('div','tbl');proofs.append(list);inner.append(proofs);
 const active=e=>this.over.has(e.k)?this.over.get(e.k).on:e.positive;
 const redraw=()=>{cancelAnimationFrame(this.frame);this.frame=requestAnimationFrame(()=>{if(!this.isConnected||!details.open)return;svg.replaceChildren();const r=plot.getBoundingClientRect();
 for(const e of edges.filter(active)){const a=endpoints.get(e.a).getBoundingClientRect(),b=endpoints.get(e.b).getBoundingClientRect();const y1=a.top-r.top+a.height/2,y2=b.top-r.top+b.height/2;let x=e.wide?13:33,dx=e.wide?3:22;
 const path=document.createElementNS(svg.namespaceURI,'path');for(const [attr,val] of Object.entries({d:'M '+x+' '+y1+' C '+dx+' '+y1+' '+dx+' '+y2+' '+x+' '+y2,fill:'none',stroke:e.wide?'#704994':'#126b54','stroke-width':e.wide?'7':'1.8','stroke-opacity':e.wide?'.42':'.64','stroke-linecap':'round','data-edge':e.k,'data-kind':e.wide?'paragraph':'sentence'}))path.setAttribute(attr,val);svg.append(path);}
 })};
 const refresh=()=>{const on=edges.filter(active);tally.textContent=total+' 句 · '+on.filter(e=>!e.wide).length+' 条句间线 · '+on.filter(e=>e.wide).length+' 条段间线';redraw()};
 for(const e of edges){const row=node('div','entry');row.dataset.pair=e.k;const label=node('div','label',(e.wide?'跨段 ':'句间 ')+e.k);const why=node('div','why',e.why);const st=node('span','state');const btn=node('button'),reset=node('button','','恢复规则');btn.type=reset.type='button';
 const sync=()=>{st.textContent=(this.over.has(e.k)?'人工：':'规则：')+(active(e)?'连线':'不连线');btn.textContent=active(e)?'隐藏此线':'手动连线';reset.hidden=!this.over.has(e.k);refresh()};
 btn.onclick=()=>{this.over.set(e.k,{on:!active(e),identity:e.identity,unique:e.unique});sync()};reset.onclick=()=>{this.over.delete(e.k);sync()};row.append(label,why,st,node('br'),btn,reset);list.append(row);sync()}
 this.ro=new ResizeObserver(redraw);this.ro.observe(plot);details.addEventListener('toggle',redraw);refresh()}
}
if(!customElements.get('gp-argument-links'))customElements.define('gp-argument-links',ArgumentLinks);
})();
