// Drawings for the boxing games' how-to-play screens (PunchHowTo.jsx).
// Each step: { say: caption HTML (b.Y / b.L / b.R / small), svg: () => SVG markup, viewBox 0 0 1000 500 }.
// Orange = left, blue = right, same as HAND_COLOR and the pad's lights.
/* eslint-disable */
const SK='#f2c29b',SH='#f4f4f4',PA='#1d2a72',GL='#E0262B',L='#FFB020',R='#4DA3FF',Y='#FFD23F',W='#ffffff';
const T=(x,y,t,c,s)=>`<text x="${x}" y="${y}" text-anchor="middle" font-family="Kanit" font-weight="700" font-size="${s||34}" fill="${c||W}">${t}</text>`;
const glove2=(x,y,r,flip)=>`<g transform="translate(${x} ${y})${flip?' scale(-1 1)':''}"><rect x="${-r*.6}" y="${r*.55}" width="${r*1.2}" height="${r*.7}" rx="${r*.18}" fill="#f4f4f4"/><ellipse rx="${r}" ry="${r*.92}" fill="${GL}"/><ellipse cx="${-r*.86}" cy="${r*.22}" rx="${r*.3}" ry="${r*.46}" fill="${GL}" transform="rotate(-20 ${-r*.86} ${r*.22})"/><ellipse cx="${-r*.25}" cy="${-r*.45}" rx="${r*.42}" ry="${r*.22}" fill="#fff" opacity=".25"/></g>`;
const floor=`<rect y="400" width="1000" height="100" fill="#151b3d"/><rect y="398" width="1000" height="4" fill="#2C4A7A"/>`;
const glove=(x,y,r,c)=>`<g transform="translate(${x} ${y})"><rect x="${-r*.62}" y="${r*.55}" width="${r*1.24}" height="${r*.6}" rx="${r*.18}" fill="#f4f4f4"/><ellipse rx="${r}" ry="${r*.9}" fill="${c||GL}"/><ellipse cx="${-r*.85}" cy="${r*.25}" rx="${r*.3}" ry="${r*.45}" fill="${c||GL}" transform="rotate(-20 ${-r*.85} ${r*.25})"/><path d="M${-r*.55} ${-r*.42}Q0 ${-r*.78} ${r*.55} ${-r*.42}" stroke="#fff" stroke-opacity=".4" stroke-width="${r*.1}" fill="none" stroke-linecap="round"/></g>`;
// ตัวคนมุมข้าง หันขวา (ศูนย์กลางที่สะโพก)
const side=(arm,legs)=>`<circle cx="0" cy="-205" r="30" fill="${SK}"/><path d="M-30-212a30 30 0 0 1 60 0q-30-18-60 0" fill="#2a1d18"/><path d="M0-172V-80" stroke="${SH}" stroke-width="44" stroke-linecap="round"/>${legs||`<path d="M0-75L-22 0M0-75L22 0" stroke="${PA}" stroke-width="20" stroke-linecap="round"/>`}${arm}`;
const pad=(x,c)=>`<rect x="${x-10}" y="150" width="20" height="250" fill="#8a6a45"/><rect x="${x-50}" y="390" width="100" height="16" rx="6" fill="#5b4630"/><rect x="${x-36}" y="110" width="72" height="120" rx="22" fill="${c||'#2e3a78'}" stroke="#ffffff55" stroke-width="4"/>`;

export const STEPS={
power:[
 {say:'สวม<b class="Y">นวม</b>ให้ครบทั้งสองข้าง<small>รัดสายให้กระชับ ก่อนเริ่มเล่นทุกครั้ง</small>',
  svg:()=>`<rect y="400" width="1000" height="100" fill="#2C4A7A"/>
   <g class="a" style="animation:rise 5s ease-out infinite"><path d="M330 520v-80" stroke="${SK}" stroke-width="64" stroke-linecap="round"/>${glove2(330,380,100)}</g>
   <g class="a" style="animation:rise 5s ease-out infinite .2s"><path d="M670 520v-80" stroke="${SK}" stroke-width="64" stroke-linecap="round"/>${glove2(670,380,100,1)}</g>
   <g class="a" style="animation:ok 5s ease-out infinite"><circle cx="500" cy="120" r="58" fill="#2bd27a"/><path d="M470 120l21 21 40-42" stroke="#fff" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`},
 {say:'ยืนห่างจากเป้า<br><b class="Y">1 ช่วงแขน</b><small>ยืดแขนสุดแล้ว นวมเกือบแตะเป้า</small>',
  svg:()=>`<rect y="420" width="1000" height="80" fill="#2C4A7A"/>
   <rect x="670" y="200" width="22" height="220" fill="#9b7350"/><rect x="630" y="412" width="102" height="16" rx="6" fill="#6b4c32"/><rect x="636" y="120" width="90" height="130" rx="28" fill="#4a5ca8"/>
   <g transform="translate(330 420)"><circle cx="0" cy="-250" r="42" fill="${SK}"/><path d="M-42-258a42 42 0 0 1 84 0q-42-27-84 0" fill="#3b2416"/><circle cx="15" cy="-248" r="5" fill="#3b2416"/><path d="M8-228q11 8 22 0" stroke="#3b2416" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="-36" y="-204" width="72" height="116" fill="#2e8b57"/><path d="M-15-88L-25 0M15-88L25 0" stroke="#e8ecff" stroke-width="22" stroke-linecap="round"/>
    <path d="M20-176H290" stroke="${SK}" stroke-width="22" stroke-linecap="round"/>${glove2(325,-176,44)}</g>
   <path d="M330 70H650" stroke="${Y}" stroke-width="8"/><path d="M330 48v44M650 48v44" stroke="${Y}" stroke-width="8"/>${T(490,52,'1 ช่วงแขน',Y,40)}`},
 {say:'ได้ยิน<b class="Y">เสียง “ติ๊ด!”</b><br>ก้าวขาเข้าไป แล้วต่อยเป้า<small>ต่อยเสร็จ ถอยกลับมายืนที่เดิม</small>',
  svg:()=>{
   const D='dur="5s" repeatCount="indefinite"';
   const kt='keyTimes="0;.18;.42;.52;.6;.82;.94;1"';
   const pill=(x,t,on)=>`<rect x="${x-95}" y="18" width="190" height="54" rx="27" fill="#ffffff14"><animate attributeName="fill" ${D} keyTimes="0;${on[0]};${on[1]};1" values="#ffffff14;#FFD23F;#ffffff14;#ffffff14" calcMode="discrete"/></rect>
     <text x="${x}" y="55" text-anchor="middle" font-family="Kanit" font-weight="800" font-size="30" fill="#fff">${t}<animate attributeName="fill" ${D} keyTimes="0;${on[0]};${on[1]};1" values="#fff;#141a2e;#fff;#fff" calcMode="discrete"/></text>`;
   return `<rect y="420" width="1000" height="80" fill="#2C4A7A"/>
   ${pill(290,'1 ได้ยินเสียง',[0.0001,.2])}${pill(500,'2 ก้าวขา',[.2,.5])}${pill(710,'3 ต่อย!',[.5,.82])}
   <g opacity="0"><animate attributeName="opacity" ${D} keyTimes="0;.2;1" values="1;0;0" calcMode="discrete"/>
     <path d="M70 170h36l42-34v112l-42-34H70z" fill="${Y}"/>
     ${[0,1,2].map(i=>`<path d="M172 ${152-i*16}q${28+i*18} ${40+i*16} 0 ${80+i*32}" stroke="${Y}" stroke-width="8" fill="none" stroke-linecap="round"><animate attributeName="opacity" values="0;1;0" dur="0.5s" begin="${i*0.12}s" repeatCount="indefinite"/></path>`).join('')}
     ${T(130,330,'ติ๊ด!',Y,64)}</g>
   <rect x="760" y="210" width="22" height="210" fill="#9b7350"/><rect x="720" y="412" width="102" height="16" rx="6" fill="#6b4c32"/>
   <rect x="726" y="130" width="90" height="130" rx="28" fill="#4a5ca8"/><rect x="718" y="122" width="106" height="146" rx="34" fill="none" stroke="${Y}" stroke-width="8" opacity="0"><animate attributeName="opacity" ${D} keyTimes="0;.2;1" values="1;0;0" calcMode="discrete"/></rect>
   <circle cx="726" cy="195" r="50" fill="none" stroke="${Y}" stroke-width="8" opacity="0"><animate attributeName="opacity" ${D} keyTimes="0;.52;.54;.66;1" values="0;0;1;0;0"/><animate attributeName="r" ${D} keyTimes="0;.52;.66;1" values="40;40;95;95"/></circle>
   <g><animateTransform attributeName="transform" type="translate" ${D} ${kt} values="300 420;300 420;420 420;420 420;420 420;420 420;300 420;300 420"/>
     <path d="M-15-88L-25 0" stroke="#e8ecff" stroke-width="22" stroke-linecap="round"><animate attributeName="d" ${D} ${kt} values="M-15-88L-25 0;M-15-88L-25 0;M-15-88L-70 0;M-15-88L-70 0;M-15-88L-70 0;M-15-88L-70 0;M-15-88L-25 0;M-15-88L-25 0"/></path>
     <path d="M15-88L25 0" stroke="#e8ecff" stroke-width="22" stroke-linecap="round"><animate attributeName="d" ${D} ${kt} values="M15-88L25 0;M15-88L25 0;M15-88L55 0;M15-88L55 0;M15-88L55 0;M15-88L55 0;M15-88L25 0;M15-88L25 0"/></path>
     <circle cx="0" cy="-250" r="42" fill="${SK}"/><path d="M-42-258a42 42 0 0 1 84 0q-42-27-84 0" fill="#3b2416"/><circle cx="15" cy="-248" r="5" fill="#3b2416"/><path d="M8-228q11 8 22 0" stroke="#3b2416" stroke-width="4" fill="none" stroke-linecap="round"/>
     <rect x="-36" y="-204" width="72" height="116" fill="#2e8b57"/>
     <path d="M20-176L70-196" stroke="${SK}" stroke-width="22" stroke-linecap="round"><animate attributeName="d" ${D} ${kt} values="M20-176L70-196;M20-176L70-196;M20-176L70-196;M20-176L70-196;M20-176L262-176;M20-176L262-176;M20-176L70-196;M20-176L70-196"/></path>
     <g><animateTransform attributeName="transform" type="translate" ${D} ${kt} values="96 -205;96 -205;96 -205;96 -205;290 -176;290 -176;96 -205;96 -205"/>${glove2(0,0,42)}</g>
   </g>`}},
],
rhythm:[]
};
STEPS.rhythm=[STEPS.power[0],
 {say:'ไฟ<b class="L">สีส้ม</b> ขึ้น<br>ต่อยด้วย<b class="L">มือซ้าย</b>',
  svg:()=>lights('L')},
 {say:'ไฟ<b class="R">สีฟ้า</b> ขึ้น<br>ต่อยด้วย<b class="R">มือขวา</b>',
  svg:()=>lights('R')}];
function lights(h){
  const on=h==='L'?L:R;
  return `${floor}
   <rect x="470" y="140" width="60" height="260" fill="#8a6a45"/>
   <rect x="300" y="60" width="400" height="160" rx="40" fill="#2e3a78" stroke="#ffffff44" stroke-width="4"/>
   <circle cx="400" cy="140" r="58" style="--c:${L};animation:${h==='L'?'light 4s infinite':'none'}" fill="#ffffff14" stroke="${h==='L'?'#fff':'#ffffff44'}" stroke-width="5"/>
   <circle cx="600" cy="140" r="58" style="--c:${R};animation:${h==='R'?'light 4s infinite':'none'}" fill="#ffffff14" stroke="${h==='R'?'#fff':'#ffffff44'}" stroke-width="5"/>
   ${T(400,152,'ซ้าย',W,30)}${T(600,152,'ขวา',W,30)}
   <g style="animation:${h==='L'?'punchL 4s ease-in-out infinite':'none'};opacity:${h==='L'?1:.35}">${glove(250,410,74)}</g>
   <g transform="translate(1000 0) scale(-1 1)"><g style="animation:${h==='R'?'punchL 4s ease-in-out infinite':'none'};opacity:${h==='R'?1:.35}">${glove(250,410,74)}</g></g>
   <g class="a" style="animation:boom 4s infinite"><circle cx="${h==='L'?400:600}" cy="140" r="70" fill="none" stroke="${on}" stroke-width="8"/></g>
   ${T(h==='L'?140:860,300,h==='L'?'มือซ้าย':'มือขวา',on,40)}`;
}


export const HOWTO_CSS = `
@keyframes cdpop{0%{transform:scale(1.6);opacity:0}20%{transform:scale(1);opacity:1}85%{opacity:1}100%{opacity:.2;transform:scale(.9)}}
@keyframes rise{0%{transform:translateY(240px)}18%,100%{transform:translateY(0)}}
@keyframes ok{0%,22%{opacity:0;transform:scale(.3)}32%,100%{opacity:1;transform:scale(1)}}
@keyframes light{0%,15%{fill:#ffffff14}22%,100%{fill:var(--c)}}
@keyframes punchL{0%,30%{transform:translate(0,0) scale(1)}50%,62%{transform:translate(150px,-150px) scale(.62)}80%,100%{transform:translate(0,0) scale(1)}}
@keyframes boom{0%,48%{opacity:0;transform:scale(.5)}55%{opacity:1;transform:scale(1.1)}75%,100%{opacity:0;transform:scale(1.6)}}
.a{transform-box:fill-box;transform-origin:center}
`
