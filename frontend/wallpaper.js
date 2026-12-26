'use strict';

// 只保留一张经画布缩放、重新编码的副本，不把原图或路径写入偏好。
const wallpaper=(()=>{
  async function read(file){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16*1024*1024)
      throw Error('请选择 16 MB 以内的 JPG、PNG 或 WebP 图片。');
    const url=URL.createObjectURL(file),image=new Image();
    try{
      image.src=url;
      await image.decode();
      const scale=Math.min(1,1440/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const result=canvas.toDataURL('image/jpeg',.8);
      if(!result.startsWith('data:image/jpeg;base64,'))throw Error();
      return result;
    }catch{throw Error('无法读取这张图片，请换一张。')}
    finally{URL.revokeObjectURL(url)}
  }

  // 用低分辨率色块找主要颜色和差异较大的第二种颜色。
  function colors(image){
    const c=document.createElement('canvas');
    c.width=c.height=24;
    const ctx=c.getContext('2d');
    ctx.drawImage(image,0,0,24,24);
    const data=ctx.getImageData(0,0,24,24).data,bins=new Map();
    for(let i=0;i<data.length;i+=4){
      const [r,g,b]=data.subarray(i,i+3);
      const id=(r>>5)*64+(g>>5)*8+(b>>5);
      const bin=bins.get(id)||{sum:[0,0,0],count:0};
      bin.sum[0]+=r;bin.sum[1]+=g;bin.sum[2]+=b;bin.count++;
      bins.set(id,bin);
    }
    const swatches=[...bins.values()].map(({sum,count})=>{
      const rgb=sum.map(c=>Math.round(c/count));
      const chroma=Math.max(...rgb)-Math.min(...rgb);
      return {rgb,score:Math.sqrt(count)*(chroma+10)};
    }).sort((a,b)=>b.score-a.score);
    const first=swatches[0].rgb;
    const second=swatches.find(({rgb})=>Math.hypot(...rgb.map((c,i)=>c-first[i]))>100);
    return [first,second?.rgb||first];
  }

  function show(url){
    for(const parent of [document.body,document.getElementById('dayCard'),document.querySelector('.themeSample')]){
      if(!parent)continue;
      let image=parent.querySelector(':scope > .wallImage');
      if(!url){image?.remove();continue}
      if(!image){
        image=new Image();image.className='wallImage';image.alt='';
        parent.prepend(image);
      }
      if(image.src!==url)image.src=url;
    }
  }
  return {read,colors,show};
})();
