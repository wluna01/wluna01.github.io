(() => {
  const models = ['LR', 'RNN', 'RNNatt', 'CNN', 'CAML'];
  const palette = { blue: '#3478a7', orange: '#d87527', grid: '#d8cfbd', ink: '#352d22' };
  const training = {
    'lstm-base': { title: 'LSTM-attention without KSI', loss: [.061,.052,.045,.041,.0375,.0355,.034,.0326,.0316,.0302,.029,.028,.0273,.0266,.0259,.0252,.0246,.024,.0234,.0229,.0224,.0219,.0214,.021,.0205,.020], recall: [.595,.724,.755,.772,.784,.795,.802,.798,.800,.803,.806,.805,.808,.806,.805,.806,.803,.802] },
    'lstm-ksi': { title: 'LSTM-attention with KSI', loss: [.073,.0475,.0428,.0404,.0385,.0369,.0356,.0345,.0335,.0327,.0319,.0312,.0305,.0299,.0293], recall: [.512,.577,.603,.621,.636,.647,.659,.666,.670,.675,.674,.669,.663,.660,.661] },
    'caml-base': { title: 'CAML without KSI', loss: [.053,.038,.033,.0305,.029,.0275,.0265,.0255,.0247,.024,.0234,.0228,.0223,.0218,.0213,.0208,.0204,.020], recall: [.595,.710,.755,.772,.784,.795,.802,.798,.800,.803,.806,.805,.808,.806,.805,.806,.803,.802] },
    'caml-ksi': { title: 'CAML with KSI', loss: [.073,.0475,.0428,.0404,.0385,.0369,.0356,.0345,.0335,.0327,.0319,.0312,.0305,.0299,.0293], recall: [.512,.577,.603,.621,.636,.647,.659,.666,.670,.675,.674,.669,.663,.660,.661] }
  };
  function svg(title, desc, body, viewBox='0 0 760 420') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${title}"><title>${title}</title><desc>${desc}</desc>${body}</svg>`;
  }
  function lineChart(key) {
    const d = training[key], W=760,H=420,L=70,R=65,T=42,B=62, pw=W-L-R,ph=H-T-B;
    const xMax=Math.max(d.loss.length,d.recall.length)-1;
    const lmin=Math.min(...d.loss)-.003,lmax=Math.max(...d.loss)+.003;
    const rmin=Math.min(...d.recall)-.035,rmax=Math.max(...d.recall)+.035;
    const x=i=>L+pw*i/xMax, yl=v=>T+ph-(v-lmin)/(lmax-lmin)*ph, yr=v=>T+ph-(v-rmin)/(rmax-rmin)*ph;
    let grid='';
    for(let i=0;i<5;i++){const y=T+i*ph/4; grid+=`<line x1="${L}" y1="${y}" x2="${W-R}" y2="${y}" stroke="${palette.grid}" stroke-width="1"/><text x="${L-10}" y="${y+4}" text-anchor="end" class="tick">${(lmax-(lmax-lmin)*i/4).toFixed(3)}</text><text x="${W-R+10}" y="${y+4}" class="tick orange-text">${(rmax-(rmax-rmin)*i/4).toFixed(2)}</text>`;}
    const path=(vals,scale)=>vals.map((v,i)=>`${i?'L':'M'}${x(i).toFixed(1)},${scale(v).toFixed(1)}`).join(' ');
    const body=`<style>text{font-family:Georgia,"Times New Roman",serif;fill:${palette.ink}}.tick{font-size:13px}.orange-text{fill:${palette.orange}}</style><text x="${W/2}" y="24" text-anchor="middle" class="plot-title" font-size="18.7">${d.title}</text>${grid}<path d="M${L} ${T}V${T+ph}H${W-R}" fill="none" stroke="${palette.ink}"/><path d="${path(d.loss,yl)}" fill="none" stroke="${palette.blue}" stroke-width="3" stroke-linejoin="round"/><path d="${path(d.recall,yr)}" fill="none" stroke="${palette.orange}" stroke-width="3" stroke-linejoin="round"/><text x="${W/2}" y="${H-15}" text-anchor="middle" font-size="14">Epoch</text><text transform="translate(20 ${T+ph/2}) rotate(-90)" text-anchor="middle" font-size="14" fill="${palette.blue}">Training loss</text><text transform="translate(${W-17} ${T+ph/2}) rotate(90)" text-anchor="middle" font-size="14" fill="${palette.orange}">Validation recall</text><line x1="${L+45}" y1="${H-40}" x2="${L+70}" y2="${H-40}" stroke="${palette.blue}" stroke-width="3"/><text x="${L+78}" y="${H-36}" font-size="13">Training loss</text><line x1="${L+190}" y1="${H-40}" x2="${L+215}" y2="${H-40}" stroke="${palette.orange}" stroke-width="3"/><text x="${L+223}" y="${H-36}" font-size="13">Validation recall</text>`;
    return svg(d.title,'Approximate training loss and validation recall values traced visually from the original chart.',body);
  }
  function bars(ksi) {
    const original=ksi?[.738,.798,.802,.775,.814]:[.724,.772,.791,.753,.806];
    const reproduced=ksi?[.693,.696,.696,.688,.678]:[.746,.649,.804,.749,.804];
    const title=`Top-10 recall ${ksi?'with':'without'} KSI`;
    const W=760,H=380,L=62,R=24,T=48,B=60,pw=W-L-R,ph=H-T-B;
    let body=`<style>text{font-family:Georgia,"Times New Roman",serif;fill:${palette.ink}}.tick{font-size:13px}</style><text x="${W/2}" y="25" text-anchor="middle" class="plot-title" font-size="18.7">${title}</text>`;
    for(let i=0;i<=4;i++){const val=i*.25,y=T+ph-(val)*ph;body+=`<line x1="${L}" y1="${y}" x2="${W-R}" y2="${y}" stroke="${palette.grid}"/><text class="tick" x="${L-10}" y="${y+4}" text-anchor="end">${val.toFixed(2)}</text>`;}
    const gw=pw/models.length, bw=gw*.28;
    models.forEach((m,i)=>{const cx=L+gw*(i+.5);[[original[i],palette.blue,-bw/2],[reproduced[i],palette.orange,bw/2]].forEach(([v,c,off])=>{const h=v*ph,y=T+ph-h;body+=`<rect x="${cx+off}" y="${y}" width="${bw}" height="${h}" rx="2" fill="${c}"/><title>${m}: ${v.toFixed(3)}</title>`;});body+=`<text x="${cx}" y="${H-34}" text-anchor="middle" font-size="14">${m}</text>`;});
    body+=`<line x1="${L+140}" y1="${H-18}" x2="${L+164}" y2="${H-18}" stroke="${palette.blue}" stroke-width="9"/><text x="${L+172}" y="${H-14}" font-size="13">Original</text><line x1="${L+265}" y1="${H-18}" x2="${L+289}" y2="${H-18}" stroke="${palette.orange}" stroke-width="9"/><text x="${L+297}" y="${H-14}" font-size="13">Reproduced</text>`;
    return svg(title,'Exact values from Table III comparing original and reproduced model recall.',body);
  }
  function distribution() {
    const blue=[0,.000002,.000018,.00024,.00019,.00014,.00008,.000056,.000054,.00003,.000018,.000011,.000005,.000002,.000001,.0000006,.0000003];
    const orange=[0,.000003,.000017,.00012,.000185,.00017,.000135,.000105,.000075,.00006,.00005,.000032,.000018,.000008,.000004,.000003,.000002];
    const W=760,H=420,L=66,R=25,T=38,B=64,pw=W-L-R,ph=H-T-B,max=.00025;
    const path=a=>a.map((v,i)=>`${i?'L':'M'}${(L+i*pw/(a.length-1)).toFixed(1)},${(T+ph-v/max*ph).toFixed(1)}`).join(' ');
    let body=`<style>text{font-family:Georgia,"Times New Roman",serif;fill:${palette.ink}}.tick{font-size:13px}</style><text x="${W/2}" y="24" text-anchor="middle" class="plot-title" font-size="18.7">Words per disease entry</text>`;
    for(let i=0;i<=5;i++){const v=max*(1-i/5),y=T+i*ph/5;body+=`<line x1="${L}" y1="${y}" x2="${W-R}" y2="${y}" stroke="${palette.grid}"/><text x="${L-8}" y="${y+4}" class="tick" text-anchor="end">${v.toFixed(5)}</text>`;}
    body+=`<path d="${path(blue)}" fill="none" stroke="${palette.blue}" stroke-width="3"/><path d="${path(orange)}" fill="none" stroke="${palette.orange}" stroke-width="3"/><text x="${W/2}" y="${H-17}" text-anchor="middle" font-size="14">Number of words in disease entry</text><line x1="${W-184}" y1="${T+14}" x2="${W-160}" y2="${T+14}" stroke="${palette.blue}" stroke-width="3"/><text x="${W-153}" y="${T+19}" font-size="13">Feb 2019</text><line x1="${W-184}" y1="${T+39}" x2="${W-160}" y2="${T+39}" stroke="${palette.orange}" stroke-width="3"/><text x="${W-153}" y="${T+44}" font-size="13">Nov 2024</text>`;
    return svg('Wikipedia disease-entry word-count distributions','Approximate density curves traced visually from the original chart.',body);
  }
  document.querySelectorAll('.native-chart[data-chart]').forEach(el=>{
    const key=el.dataset.chart;
    el.innerHTML=key==='knowledge-distribution'?distribution():key==='recall-without-ksi'?bars(false):key==='recall-with-ksi'?bars(true):lineChart(key);
  });
})();
