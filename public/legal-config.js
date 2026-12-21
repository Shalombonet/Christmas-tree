fetch('/api/config').then(r=>r.ok?r.json():{}).then(c=>{
  const operator=document.getElementById('operator');
  if(operator)operator.textContent=c.operatorName||'A Wish Tree operator';
  const address=document.getElementById('address');
  if(address)address.textContent=c.operatorAddress?c.operatorAddress+' · ':'';
  const retention=document.getElementById('retention');
  if(retention)retention.textContent=c.backupRetention?c.backupRetention+' days':'the period configured by the operator';
  for(const id of ['whatsapp','contact-whatsapp','report-link']){
    const link=document.getElementById(id);
    if(link&&c.whatsappNumber){
      const report=id==='report-link'?'?text='+encodeURIComponent('Please review a message on A Wish Tree. Tree link: '):'';
      link.href='https://wa.me/'+c.whatsappNumber+report;
      link.hidden=false;
    }
  }
}).catch(()=>{});
