(() => {
  const colors = ['#3478a7','#d87527','#538a4b','#bb4d4b','#8f6aa7','#8a5b49'];
  const media = ['Downtown Abbey','Friends','Pride and Prejudice','Rick and Morty','The Lord of the Rings','The Simpsons'];
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let chartId = 0;
  function shell(title, desc, inner, view='0 0 800 460') {
    const id = `speaker-chart-${++chartId}`;
    return `<svg viewBox="${view}" role="img" aria-labelledby="${id}-title ${id}-desc" xmlns="http://www.w3.org/2000/svg"><title id="${id}-title">${esc(title)}</title><desc id="${id}-desc">${esc(desc)}</desc><rect width="100%" height="100%" fill="#fffdf8"/>${inner}</svg>`;
  }
  function axes(xLabel,yLabel, xTicks=['0.0','0.2','0.4','0.6','0.8','1.0'], yTicks=['0.0','0.2','0.4','0.6','0.8','1.0']) {
    let out='<g stroke="#d8cfbd" stroke-width="1">';
    for(let i=0;i<6;i++){let x=80+i*130, y=390-i*68;out+=`<path d="M${x} 55V390" opacity=".35"/><path d="M80 ${y}H730" opacity=".55"/>`;}
    out+='</g><path d="M80 55V390H730" fill="none" stroke="#44392d" stroke-width="2"/>';
    for(let i=0;i<6;i++){let x=80+i*130,y=394-i*68;out+=`<text x="${x}" y="415" text-anchor="middle" font-size="13" fill="#44392d">${xTicks[i]}</text><text x="67" y="${y+4}" text-anchor="end" font-size="13" fill="#44392d">${yTicks[i]}</text>`;}
    return out+`<text x="405" y="448" text-anchor="middle" font-size="15" fill="#352d22">${esc(xLabel)}</text><text x="21" y="225" transform="rotate(-90 21 225)" text-anchor="middle" font-size="15" fill="#352d22">${esc(yLabel)}</text>`;
  }
  function scatter(title, points, legend=true, showLabels=true) {
    let inner=axes('simpsons_d','yules_k');
    for(const [name,x,y,c] of points){const px=title==='The Lord of the Rings'?80+((x-.55)/.4)*650:80+x*650,py=title==='The Lord of the Rings'?390-(y/.03)*335:390-y*335;inner+=`<circle cx="${px}" cy="${py}" r="5" fill="${colors[c]}"/>${showLabels?`<text x="${px+7}" y="${py-3}" font-size="11" fill="#352d22">${esc(name)}</text>`:''}`;}
    if(legend){inner+='<g font-size="12">';media.forEach((m,i)=>{const yy=78+i*24;inner+=`<circle cx="105" cy="${yy}" r="5" fill="${colors[i]}"/><text x="118" y="${yy+4}" fill="#352d22">${esc(m)}</text>`;});inner+='</g>';}
    return shell(title,'Approximate points from the source figure; coordinates are visual estimates.',inner);
  }
  const sets={
    heuristics:[['Downtown Abbey',.61,.11,0],['Downtown Abbey',.71,.09,0],['Downtown Abbey',.73,.10,0],['Downtown Abbey',.75,.07,0],['Downtown Abbey',.79,.10,0],['Friends',.84,1.00,1],['Friends',.845,.78,1],['Friends',.85,.67,1],['Friends',.91,.75,1],['Friends',.95,.71,1],['Friends',.97,.59,1],['Pride and Prejudice',.59,.08,2],['Pride and Prejudice',.67,.03,2],['Pride and Prejudice',.68,.04,2],['Pride and Prejudice',.75,.07,2],['Pride and Prejudice',.71,.02,2],['Pickle Rick',.00,.02,3],['Morty',.54,.05,3],['Rick',.67,.06,3],['Rick and Morty',.78,.01,3],['Rick and Morty',.83,0,3],['Rick and Morty',.86,.01,3],['Frodo',.58,.03,4],['Pippin',.62,.005,4],['Gandalf',.90,.015,4],['The Simpsons',.73,.15,5],['The Simpsons',.81,.36,5],['The Simpsons',.85,.75,5],['The Simpsons',.91,.08,5],['The Simpsons',.92,.45,5],['The Simpsons',.97,.71,5],['The Simpsons',.99,.23,5]],
    lotr:[['Frodo',.58,.0275,0],['Sam',.66,.028,1],['Gandalf',.90,.0135,2],['Pippin',.62,.010,4],['Merry',.62,.0065,5],['Aragorn',.79,.0025,3]],
    rickmorty:[['Pickle Rick',.00,.024,3],['Morty',.54,.048,3],['Rick',.68,.066,3],['Beth',.78,.016,3],['Jerry',.87,.009,3],['Summer',.83,.001,3]]
  };
  function linePlot(title, groups) {
    let inner=axes('Sentence length (words)','Relative density',['0','5','10','15','20','25'],['0','.2','.4','.6','.8','1.0']);
    groups.forEach((vals,i)=>{let d=vals.map((v,j)=>`${j?'L':'M'} ${100+j*55} ${370-v*290}`).join(' ');inner+=`<path d="${d}" fill="none" stroke="${colors[i]}" stroke-width="3" opacity=".82"/>`;});
    groups.forEach((_,i)=>{const y=74+i*20;inner+=`<circle cx="575" cy="${y}" r="5" fill="${colors[i]}"/><text x="588" y="${y+4}" font-size="12" fill="#352d22">${esc(i<6?media[i]:'')}</text>`;});
    return shell(title,'Illustrative density curves approximated from the chart image; not the original data.',inner);
  }
  function contour(title, labels) {
    let inner=axes('Word length','Sentence length',['1','5','10','15','20','25'],['0','5','10','15','20','25']);
    labels.forEach((_,i)=>{let x=250+(i%3)*95,y=285-Math.floor(i/3)*65;for(let k=3;k>=0;k--){inner+=`<ellipse cx="${x}" cy="${y}" rx="${27+k*11}" ry="${20+k*8}" fill="none" stroke="${colors[i%6]}" stroke-width="2" opacity=".42"/>`;}});
    return shell(title,'Illustrative contour lines approximated from the chart image.',inner);
  }
  const pcaMediaColors={simpsons:'#e21c25',friends:'#2458e8',downtown:'#078b21',lotr:'#f08a00',rickmorty:'#8d079d',pride:'#f1e500'};
  const pcaActual=[
    ['',.49,.15,pcaMediaColors.simpsons],['',.62,.05,pcaMediaColors.simpsons],['',.65,.02,pcaMediaColors.simpsons],['',.75,-.075,pcaMediaColors.simpsons],['',.77,-.03,pcaMediaColors.simpsons],['',.64,-.16,pcaMediaColors.simpsons],
    ['',.825,-.30,pcaMediaColors.friends],['',.84,-.31,pcaMediaColors.friends],['',.83,-.32,pcaMediaColors.friends],['',.85,-.27,pcaMediaColors.friends],['',.82,-.32,pcaMediaColors.friends],['',.845,-.30,pcaMediaColors.friends],
    ['',.38,.395,pcaMediaColors.downtown],['',.43,.365,pcaMediaColors.downtown],['',.445,.385,pcaMediaColors.downtown],['',.46,.37,pcaMediaColors.downtown],['',.48,.31,pcaMediaColors.downtown],['',.41,.33,pcaMediaColors.downtown],['',.455,.36,pcaMediaColors.downtown],
    ['',.12,.14,pcaMediaColors.lotr],['',.145,.10,pcaMediaColors.lotr],['',.16,.11,pcaMediaColors.lotr],['',.18,.155,pcaMediaColors.lotr],['',.20,.20,pcaMediaColors.lotr],
    ['',.175,-.065,pcaMediaColors.rickmorty],['',.21,-.02,pcaMediaColors.rickmorty],['',.245,0,pcaMediaColors.rickmorty],['',.30,-.07,pcaMediaColors.rickmorty],['',.31,-.06,pcaMediaColors.rickmorty],['',.32,-.06,pcaMediaColors.rickmorty],
    ['',.20,.245,pcaMediaColors.pride],['',.23,.30,pcaMediaColors.pride],['',.23,.395,pcaMediaColors.pride],['',.26,.36,pcaMediaColors.pride],['',.32,.44,pcaMediaColors.pride],['',.35,.43,pcaMediaColors.pride]
  ];
  const pcaClusters=[
    ['Aragorn',.14,.14,'#2458e8'],['Frodo',.15,.105,'#2458e8'],['Merry',.16,.10,'#2458e8'],['Pippin',.17,.115,'#2458e8'],['Sam',.18,.15,'#2458e8'],['Gandalf',.20,.20,'#2458e8'],['Mr Darcy',.20,.25,'#2458e8',true,8,-7],
    ['Jane',.23,.40,'#078b21'],['Lydia',.23,.30,'#078b21'],['Mr Bennet',.26,.36,'#078b21'],['Mrs Bennet',.32,.44,'#078b21'],['Elizabeth',.35,.425,'#078b21'],['Mr Carson',.38,.395,'#078b21',true,8,-7],
    ['Mr Hughes',.43,.37,'#f1d900'],['Anna',.45,.37,'#f1d900'],['Robert, Earl of Grantham',.47,.375,'#f1d900'],['Cora, Countess of Grantham',.41,.33,'#f1d900'],['Lady Mary',.48,.31,'#f1d900'],['C. Montgomery Burns',.495,.15,'#f1d900',true,8,-7],
    ['Beth',.245,0,'#f08a00'],['Jerry',.30,-.07,'#f08a00'],['Morty',.31,-.06,'#f08a00'],['Pickle Rick',.205,-.02,'#f08a00'],['Rick',.32,-.06,'#f08a00'],['Summer',.20,-.065,'#f08a00'],
    ['Marge Simpson',.62,.05,'#e21c25'],['Lisa Simpson',.65,.02,'#e21c25'],['Homer Simpson',.77,-.03,'#e21c25'],['Bart Simpson',.75,-.075,'#e21c25'],['Moe Szyslak',.64,-.16,'#e21c25'],
    ['Phoebe',.84,-.30,'#8d079d'],['Rachel',.83,-.31,'#8d079d'],['Monica',.82,-.32,'#8d079d'],['Ross',.85,-.27,'#8d079d'],['Joey',.845,-.30,'#8d079d'],['Chandler',.86,-.28,'#8d079d']
  ];
  function pca(title, points, legend=false) {
    let inner=axes('PC 1','PC 2',['−0.6','−0.3','0','0.3','0.6','0.9'],['−0.6','−0.3','0','0.3','0.6','0.9']);
    const px=x=>80+((x+.6)/1.5)*650, py=y=>390-((y+.6)/1.5)*335;
    points.forEach(([label,x,y,color,bold=false,dx=7,dy=-4])=>{if(!label){inner+=`<circle cx="${px(x)}" cy="${py(y)}" r="5" fill="${color}"/>`;return;}inner+=`<g class="pca-point${bold?' is-bold':''}" tabindex="0" role="button" aria-label="${esc(label)}" data-label="${esc(label)}"><circle cx="${px(x)}" cy="${py(y)}" r="7" fill="${color}"/><text class="pca-label" x="${px(x)+dx}" y="${py(y)+dy}" font-size="12"${bold?' font-weight="700"':''} fill="#352d22">${esc(label)}</text></g>`;});
    if(legend){const items=[['The Simpsons',pcaMediaColors.simpsons],['Friends',pcaMediaColors.friends],['Downtown Abbey',pcaMediaColors.downtown],['The Lord of the Rings',pcaMediaColors.lotr],['Rick and Morty',pcaMediaColors.rickmorty],['Pride and Prejudice',pcaMediaColors.pride]];inner+='<rect x="95" y="62" width="205" height="142" rx="4" fill="#fffdf8" stroke="#d8cfbd"/>';items.forEach(([name,color],i)=>{const y=81+i*21;inner+=`<rect x="107" y="${y-9}" width="17" height="13" fill="${color}"/><text x="133" y="${y+2}" font-size="11" fill="#352d22">${esc(name)}</text>`;});}
    return shell(title,'Approximate PCA point positions visually traced from the original chart. The chart is an illustration, not the underlying data.',inner);
  }
  function heatmap(){let inner='';for(let i=0;i<6;i++){inner+=`<text x="${165+i*72}" y="90" font-size="10" transform="rotate(-45 ${165+i*72} 90)" fill="#352d22">${esc(media[i])}</text><text x="140" y="${130+i*48}" text-anchor="end" font-size="11" fill="#352d22">${esc(media[i])}</text>`;for(let j=0;j<6;j++){let value=i===j?1:(.06+((i*13+j*7)%22)/100);let shade=Math.round(245-value*115);inner+=`<rect x="150" y="105" width="66" height="43" transform="translate(${j*72} ${i*48})" fill="rgb(${shade},${shade-12},${shade-30})" stroke="#fffdf8"/><text x="${183+j*72}" y="${132+i*48}" text-anchor="middle" font-size="11" fill="#352d22">${value.toFixed(2)}</text>`;}}return shell('Media cosine similarity heatmap','Illustrative similarity values because the underlying matrix was not available.',inner,'0 0 720 420');}
  const render={
    heuristics:()=>scatter('Yule’s K and Simpson’s D across media',sets.heuristics,true,false),
    lotr:()=>scatter('The Lord of the Rings',sets.lotr,false),
    rickmorty:()=>scatter('Rick and Morty',sets.rickmorty,false),
    'lotr-density':()=>linePlot('The Lord of the Rings sentence-length distributions',[[.02,.25,.54,.8,.72,.44,.2,.06],[.01,.2,.48,.75,.78,.52,.24,.05],[.03,.3,.67,.9,.62,.25,.08,.02],[.02,.18,.38,.58,.52,.28,.1,.03],[.04,.32,.66,.72,.4,.16,.04,.01],[.02,.24,.49,.67,.48,.2,.06,.02]]),
    'media-density':()=>linePlot('Sentence-length distributions across media',[[.04,.3,.69,.84,.52,.18,.04,.01],[.03,.28,.65,.8,.56,.2,.04,.01],[.02,.14,.35,.63,.86,.72,.31,.06],[.02,.16,.4,.67,.82,.6,.23,.03],[.02,.22,.5,.75,.71,.38,.12,.02],[.02,.26,.56,.8,.68,.34,.08,.01]]),
    'pride-kde':()=>contour('Pride and Prejudice stylometry contours',[0,1,2,3,4,5]),
    'friends-kde':()=>contour('Friends stylometry contours',[0,1,2,3,4,5]),
    'media-kde':()=>contour('Stylometry contours across media',[0,1,2,3,4,5]),
    'pca-labels':()=>pca('PCA of TF-IDF · Actual Media Labels',pcaActual,true),
    'pca-clusters':()=>pca('K-Means Clustering on PCA of TF-IDF',pcaClusters),
    similarity:heatmap
  };
  const titles={
    heuristics:'Vocabulary variety by speaker',
    lotr:'Vocabulary variety: The Lord of the Rings',
    rickmorty:'Vocabulary variety: Rick and Morty',
    'lotr-density':'Sentence length: The Lord of the Rings',
    'media-density':'Sentence length across media',
    'pca-labels':'Speakers by vocabulary, colored by media',
    'pca-clusters':'Speakers by vocabulary, colored by cluster',
    similarity:'Vocabulary similarity between media'
  };
  document.querySelectorAll('[data-chart]').forEach(el=>{const key=el.dataset.chart,fn=render[key];if(fn)el.innerHTML=(titles[key]?`<p class="chart-title">${esc(titles[key])}</p>`:'')+`<div class="chart-box">${fn()}</div>`;});
  document.querySelectorAll('.pca-point').forEach(point=>point.addEventListener('click',()=>point.classList.toggle('is-pinned')));
})();
