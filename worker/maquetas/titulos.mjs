// Vertical safe area for front-facing text, in 1080 x 1920 units
export function titles(cfg){
 let ass='[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nScaledBorderAndShadow: yes\nWrapStyle: 2\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: A,Montserrat,60,&H00FFFFFF,&H00FFFFFF,&H80332313,&H9015120B,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
 const stamp=n=>'0:00:'+n.toFixed(2).padStart(5,'0')
 function add(a,b,fmt,msg,l=3){ass+='Dialogue: '+l+','+stamp(a)+','+stamp(b)+',A,,0,0,0,,{'+fmt+'}'+msg+'\n'}
 const color=c=>'\\c&H'+c.slice(4)+c.slice(2,4)+c.slice(0,2)+'&'
 const clean=s=>s.replace(/[{}\\\r\n]/g,'')
 const txt=(a,b,x,y,size,s,col='FFFFFF',extras='')=>add(a,b,'\\pos('+x+','+y+')\\fs'+size+color(col)+extras,clean(s))
 function rect(a,b,x,y,w,h,c,extra='',layer=1){
  add(a,b,'\\an7\\pos('+x+','+y+')\\p1'+color(c)+extra,'m 0 0 l '+w+' 0 '+w+' '+h+' 0 '+h+' 0 0',layer)
 }
 const sea=cfg.landscape==='playa',S=sea?'PLAYA':'SELVA',cream='FEF9EB',mint='D1E6AD',amber='FFDB83',ink='152A23'
 const t=[0,3.65,7.45,11.55,15.65,19.8,23.65,27.7,31.55,34.5,37.5,42];
 txt(0,37.5,540,207,36,cfg.brand,cream,'\\fsp9\\shad1')
 rect(0,37.5,504,253,72,4,mint)
 for(let i=0;i<10;i++){
  let a=t[i],b=t[i+1],fs=[86,67,75,72,75,71,73,76,65,73][i],fade='\\fad('+(i?100:0)+',90)\\shad3'
  let [s1,s2]=cfg.captions[i];
  const fit=Math.min(fs,Math.floor(1850/Math.max(s1.length,s2.length,1)))
  txt(a,b,540,339,fit,s1,cream,fade)
  txt(a,b,540,339+fit*1.07,fit,s2,i===0||i===2||i===7?amber:mint,fade)
 }
 function tag(a,b,x,y,msg,size=34,w=300,c=cream){
  const fade='\\fad(110,100)'
  rect(a,b,x-w/2,y-34,w,68,ink,fade+'\\alpha&H13&')
  txt(a,b,x,y,size,msg,c,fade)
 }
 tag(0,3.6,540,1410,'ECOTURISMO   /   '+S,34,515)
 tag(3.8,7.35,sea?820:515,965,sea?'Playa':'Quebrada',33,235,amber)
 for(let i=0;i<3;i++){
  let a=4.22+i*.51,x=sea?444:798,y=1240-i*283;
  tag(a,7.37,x,y,'0'+(i+1),37,83,amber)
 }
 tag(7.55,10.55,180,1235,'Entrada',34,205)
 tag(11.68,15.52,540,1350,sea?'Paso frente a las terrazas':'Cruce de la quebrada',35,568,amber)
 tag(16,19.52,540,1422,'Otra distribución',37,414)
 tag(20.25,23.52,540,1434,'Acceso común',37,374,mint)
 tag(24,27.52,540,1434,sea?'Vistas al mar':'Vistas al bosque',37,393,amber)
 tag(28,31.42,540,1434,'Escenario ilustrativo',34,463)
 tag(31.67,37.42,540,1422,'Análisis integral de proyectos',39,705,mint)
 txt(0,37.44,540,1537,27,'ESTUDIO CONCEPTUAL  /  '+S,cream,'\\fsp3\\shad2')
 for(let i=0;i<125;i++){
  let a=i*.30;rect(a,37.5,216+i*5.2,1580,6,4,mint)
 }
 for(let i=0;i<225;i++){
  let a=27.78+i*.014,X=Math.round(85+((i*401)%902)),Y=468+((i*279)%852);
  add(a,a+.32,'\\an7\\move('+X+','+Y+','+(X-39)+','+(Y+196)+')\\alpha&H55&\\p1\\fad(60,140)','m 0 0 l 2 0 -6 42 -8 42',2)
 }
 const e='\\fad(250,0)'
 rect(37.5,42,0,0,1080,1920,'0B191B','\\alpha&HDF&\\fad(420,0)',0)
 txt(37.5,42,540,288,55,cfg.brand,cream,e+'\\fsp10')
 txt(37.56,42,540,445,Math.min(77,Math.floor(1850/cfg.captions[10][0].length)),cfg.captions[10][0],cream,e)
 txt(37.68,42,540,540,Math.min(77,Math.floor(1850/cfg.captions[10][1].length)),cfg.captions[10][1],mint,e)
 rect(37.92,42,135,1284,810,180,ink,e+'\\alpha&H0B&')
 txt(37.92,42,540,1338,41,'Escríbenos en',mint,e+'\\b0')
 txt(37.92,42,540,1404,64,cfg.contact,cream,e)
 txt(38,42,540,1544,27,'ESTUDIO CONCEPTUAL  /  '+S,cream,e+'\\fsp3')
 for(let i=0;i<192;i++){let val=Math.round(255*(1-.82*Math.max(0,1-Math.max(0,i-31)/43)-.71*Math.min(1,Math.max(0,i-113)/46)));if(val<255)rect(0,42,0,10*i,1080,10,"0C1B17","\\alpha&H"+val.toString(16).padStart(2,"0")+"&",0)}
 return ass
}
