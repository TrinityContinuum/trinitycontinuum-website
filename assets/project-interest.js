document.addEventListener('DOMContentLoaded', () => {
  const form=document.getElementById('project-interest-form');
  const feedback=document.getElementById('project-interest-feedback');
  if(!form || !feedback)return;
  const assemble=()=>{
    const d=new FormData(form);
    const applications=d.getAll('applications').join(', ') || 'Not specified';
    const fields=[['Name','name'],['Organization','organization'],['Reply email','email'],['Reason','reason'],['How they heard of Trinity','source'],['Industry','industry'],['Primary question category','question_category'],['City / region','city'],['State / province','state'],['Country','country'],['Water demand / volume','water_volume'],['Water quality / grade','water_quality'],['Electrical load / power','power_load'],['Heating / cooling / thermal duty','thermal_duty'],['Site / permit / delivery constraints','site_constraints'],['Project description','project'],['Questions','questions'],['Timeline','timeline'],['Preferred response method','reply_method']];
    return 'Applications: '+applications+'\n'+fields.map(([label,key])=>label+': '+(d.get(key)||'')).join('\n\n');
  };
  const destination=()=>window.TRINITY_CONTACT_EMAIL || 'jack@trinitycontinuum.com';
  const subject=()=> 'Trinity Continuum | Project interest | '+(new FormData(form).get('organization')||'New inquiry');
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(!form.reportValidity())return;
    const draft='mailto:'+encodeURIComponent(destination())+'?subject='+encodeURIComponent(subject())+'&body='+encodeURIComponent(assemble());
    if(draft.length>1800){feedback.textContent='This inquiry is too long for a reliable email link. Use Copy inquiry below, paste into your email application and send it. Nothing has been submitted yet.';return;}
    window.location.href=draft;
    feedback.textContent='A prepared email should open. Please press Send in your email application. Nothing has been submitted by the website.';
  });
  document.getElementById('project-interest-copy')?.addEventListener('click',async()=>{
    if(!form.reportValidity())return;
    const message='To: '+destination()+'\nSubject: '+subject()+'\n\n'+assemble();
    try{await navigator.clipboard.writeText(message);feedback.textContent='Inquiry copied. Paste it into an email and send to '+destination()+'.';}
    catch{const box=document.createElement('textarea');box.value=message;box.rows=10;box.readOnly=true;box.style.width='100%';feedback.replaceChildren(document.createTextNode('Copy and email this inquiry:'),box);box.focus();box.select();}
  });
});