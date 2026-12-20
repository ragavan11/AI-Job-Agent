"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {request, type ProfileOut} from "@/lib/api";

type Job = {title:string; company:string; url:string; location:string; source:string};
type RecordItem = {
  id:number; job_id:number; job:Job; status:string; notes:string|null; applied_at:string|null;
  follow_up:string|null; resume_id:number|null; cover_letter_id:number|null;
};
type Resume = Pick<ProfileOut,"education"|"projects"|"work_history"|"skills"> & {
  id:number; label:string; is_master:boolean; summary:string; ats_score:number|null; ats_notes:string|null;
  tailored_for_job_id:number|null;
};
type Letter = {id:number; job:Job; job_id:number; content:string};
export type Library = {applications:RecordItem[]; letters:Letter[]; resumes:Resume[]};
const states=["saved","applied","interviewing","offer","rejected","withdrawn"];
const stamp=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const due=(a:RecordItem,today:string)=>!!a.follow_up && a.follow_up<=today && !["rejected","withdrawn"].includes(a.status);
const errorText=(e:unknown)=>e instanceof Error?e.message:"Request failed. Please retry.";
export function useReminders(data:Library) {
  const [today, setToday]=useState(stamp(new Date()));
  const [alerts,setAlerts]=useState(false);
  const [notice,setNotice]=useState("");
  useEffect(()=>{
    try{setAlerts("Notification" in window && Notification.permission==="granted" && localStorage.getItem("agent.alerts")==="on")}catch{}
    const timer=setInterval(()=>setToday(stamp(new Date())),30000);
    return ()=>clearInterval(timer);
  },[]);
  const pending=data.applications.filter(a=>due(a,today));
  const ids=pending.map(a=>a.id).sort().join("-");
  useEffect(()=>{
    if(!alerts || !ids || !("Notification" in window) || Notification.permission!=="granted")return;
    const key=today+"/"+ids;
    try{
      if(localStorage.getItem("agent.notified")===key)return;
      new Notification("Job Agent",{body:pending.length+" follow-up reminders due. Open your tracker."});
      localStorage.setItem("agent.notified",key);
    }catch{setNotice("Desktop alerts are unavailable here. Reminders still appear in the tracker.")}
  },[alerts,today,ids,pending.length]);
  async function toggle(){
    try{
      if(!alerts && (!("Notification" in window) || await Notification.requestPermission()!=="granted")){
        setNotice("Notifications unavailable or declined. In-app reminders remain active.");return;
      }
      localStorage.setItem("agent.alerts",alerts?"off":"on");
      setAlerts(!alerts);setNotice("");
    }catch{setNotice("Use in-app reminders on this browser.")}
  }
  return {pending,today,alerts,toggle,notice};
}
type Props={data:Library; reload:()=>Promise<void>};

function Download({path,name}:{path:string;name:string}){
  const [message,setMessage]=useState("");
  async function save(){
    setMessage("Preparing…");
    try{
      const blob=await request<Blob>(path);
      const a=document.createElement("a");
      a.href=URL.createObjectURL(blob);a.download=name;a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);setMessage("");
    }catch(e){setMessage(errorText(e))}
  }
  return <span><button className="soft" type="button" onClick={save}>↓ {name.split(".").pop()?.toUpperCase()}</button> {message}</span>;
}
export function Documents({data,reload}:Props){
  const master=data.resumes.find(r=>r.is_master);
  const [summary,setSummary]=useState(master?.summary||"");
  const [msg,setMsg]=useState("");
  const [busy,setBusy]=useState(false);
  const [query,setQuery]=useState("");
  const matches=(s:string)=>s.toLowerCase().includes(query.toLowerCase().trim());
  async function save(e:React.FormEvent){
    e.preventDefault();setBusy(true);setMsg("");
    try{
      await request("/resumes/master",{method:"PUT",body:JSON.stringify({summary})});
      await reload();setMsg("Master saved. You can now tailor it from Matches.");
    }catch(e){setMsg(errorText(e))}finally{setBusy(false)}
  }
  return <>
    <form onSubmit={save} className="panel">
      <h2>Master résumé</h2>
      <p>Combine your summary with skills, education, experience and projects from <Link href="/profile">your profile</Link>. Changes create a new version.</p>
      <textarea className="control my-3" rows={4} required maxLength={3000} aria-label="Professional summary"
        placeholder="Summarise your experience, strengths and the role you want." value={summary} onChange={e=>setSummary(e.target.value)}/>
      <button className="primary" disabled={busy||!summary.trim()}>Save master résumé</button>
      <span role="status" className="ml-3">{msg}</span>
    </form>
    <input className="control" aria-label="Search documents" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a résumé or cover letter"/>
    <h2>Résumés · {data.resumes.length}</h2>
    {data.resumes.filter(r=>matches(r.label+" "+r.summary)).map(r=><details className="panel" key={r.id}>
      <summary>{r.label} · #{r.id} {r.ats_score!=null?" · "+r.ats_score+"% keyword coverage":""}</summary>
      <p>{r.summary}</p><p>{r.skills.join(" · ")}</p>
      {r.work_history.map((w,i)=><p key={i}><b>{w.title} · {w.company}</b> {w.start} – {w.end}<br/>{w.bullets?.join(" · ")}</p>)}
      {r.projects.map((p,i)=><p key={i}><b>{p.name}</b> {p.description}</p>)}
      {r.education.map((e,i)=><p key={i}>{e.degree} · {e.school} · {e.year}</p>)}
      {r.ats_notes && <p className="rounded-lg bg-accent-soft p-3">{r.ats_notes}</p>}
      {["pdf","docx"].map(ext=><Download key={ext} name={"resume-"+r.id+"."+ext} path={"/resumes/"+r.id+"/export."+ext}/>)}
    </details>)}
    <h2>Cover letters · {data.letters.length}</h2>
    {data.letters.length===0&&<p>Create a letter from a matching job to see it here.</p>}
    {data.letters.filter(l=>matches(l.job.company+" "+l.job.title+" "+l.content)).map(l=><details className="panel" key={l.id}>
      <summary>{l.job.company} · {l.job.title} · #{l.id}</summary>
      <p className="whitespace-pre-wrap">{l.content}</p>
      <Download path={"/cover-letters/"+l.id+"/export.pdf"} name={"letter-"+l.id+".pdf"}/>
    </details>)}
  </>;
}

function Row({item,data,reload,today}:Props&{item:RecordItem;today:string}){
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  async function save(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    setBusy(true);setMsg("");
    try{
      await request("/applications/"+item.id,{method:"PATCH",body:JSON.stringify({
        status:f.get("status"),notes:f.get("notes"),follow_up:f.get("date")||null,
        resume_id:Number(f.get("resume"))||null,cover_letter_id:Number(f.get("letter"))||null
      })});
      await reload();setMsg("Changes saved.");
    }catch(e){setMsg(errorText(e))}finally{setBusy(false)}
  }
  return <details className="panel">
    <summary><span className="tag">{item.status}</span> {item.job.title} · {item.job.company}
      {item.follow_up&&<span className={due(item,today)?"tag due":"tag"}>Follow up {item.follow_up}</span>}</summary>
    <p>{item.job.location} · {item.job.source} {/^https?:\/\//i.test(item.job.url)&&<a href={item.job.url} target="_blank" rel="noreferrer">Open listing ↗</a>}</p>
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <label>Stage<select name="status" className="control" defaultValue={item.status}>{states.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Follow-up date<input type="date" name="date" className="control" defaultValue={item.follow_up||""}/></label>
      <label>Résumé<select name="resume" className="control" defaultValue={item.resume_id||""}>
        <option value="">None</option>
        {data.resumes.filter(r=>!r.tailored_for_job_id||r.tailored_for_job_id===item.job_id).map(r=><option value={r.id} key={r.id}>{r.label} #{r.id}</option>)}
      </select></label>
      <label>Cover letter<select name="letter" className="control" defaultValue={item.cover_letter_id||""}>
        <option value="">None</option>
        {data.letters.filter(l=>l.job_id===item.job_id).map(l=><option value={l.id} key={l.id}>Letter #{l.id}</option>)}
      </select></label>
      <label className="sm:col-span-2">Notes<textarea className="control" name="notes" maxLength={5000} defaultValue={item.notes||""}/></label>
      <div><button disabled={busy} className="primary">Save changes</button> <span role="status">{msg}</span></div>
    </form>
  </details>;
}

function Trend({items}:{items:RecordItem[]}){
  const weeks=Array.from({length:6},(_,i)=>{
    const day=new Date();day.setUTCDate(day.getUTCDate()-7*(5-i)-(day.getUTCDay()+6)%7);
    const key=day.toISOString().slice(0,10);day.setUTCDate(day.getUTCDate()+7);const end=day.toISOString().slice(0,10);
    const cohort=items.filter(a=>a.applied_at&&a.applied_at.slice(0,10)>=key&&a.applied_at.slice(0,10)<end&&!["withdrawn","saved"].includes(a.status));
    const responses=cohort.filter(a=>["interviewing","offer","rejected"].includes(a.status)).length;
    const offers=cohort.filter(a=>a.status==="offer").length;
    return {key,n:cohort.length,responses,offers};
  });
  const max=Math.max(...weeks.map(w=>w.n),1);
  return <section className="panel">
    <h2>Applications by week</h2><p>Current outcomes grouped by first application week (UTC). Saved and withdrawn roles are excluded.</p>
    <div className="mt-3 grid grid-cols-6 gap-2">
      {weeks.map(w=><div key={w.key} className="text-center text-xs">
        <div className="flex h-20 items-end justify-center rounded bg-base">
          <div className="flex w-full flex-col justify-end rounded bg-accent" style={{height:(w.n/max)*100+"%"}}>
            <div className="rounded bg-emerald-400" style={{height:(w.responses/(w.n||1))*100+"%"}}/>
          </div>
        </div>
        <strong>{w.key.slice(5)}</strong><br/>{w.n} sent<br/>{w.n?Math.round(100*w.responses/w.n)+"%":"—"}<br/>{w.offers} offers
      </div>)}
    </div>
    <p>Green shows the share with a response, including rejections. Dates show Monday in MM-DD format.</p>
  </section>;
}
export function Tracker({data,reload,reminders}:Props&{reminders:ReturnType<typeof useReminders>}){
  const [stage,setStage]=useState("");
  const [q,setQ]=useState("");
  const [onlyDue,setOnlyDue]=useState(false);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const list=data.applications.filter(a=>(!stage||a.status===stage)&&(!onlyDue||due(a,reminders.today))&&
    [a.job.title,a.job.company,a.notes].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  async function add(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget;
    const fields=new FormData(form);
    setError("");setBusy(true);
    try{
      await request("/workspace/jobs",{method:"POST",body:JSON.stringify({...Object.fromEntries(fields),remote:fields.has("remote")})});
      form.reset();setOnlyDue(false);setStage("");setQ("");await reload();
      setError("Tracked. An existing link keeps its original details.");
    }catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  return <>
    <div className="panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>{reminders.pending.length} follow-ups due</h2>
        <button className="soft" onClick={reminders.toggle}>{reminders.alerts?"Disable":"Enable"} browser alerts</button>
      </div>
      <p>Reminders run while the dashboard is open. Tracking and status changes never submit applications.</p>
      <span role="status">{reminders.notice}</span>
    </div>
    <details className="panel"><summary>+ Track a job from another site</summary>
      <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={add}>
        <input className="control" required aria-label="Title" name="title" placeholder="Title" maxLength={200}/>
        <input className="control" required aria-label="Company" name="company" placeholder="Company" maxLength={200}/>
        <input className="control sm:col-span-2" required type="url" name="url" placeholder="https://… posting link" aria-label="Posting link"/>
        <input className="control" name="location" aria-label="Location" placeholder="Location"/>
        <label><input type="checkbox" name="remote"/> Remote</label>
        <input className="control sm:col-span-2" name="skills" aria-label="Skills" placeholder="Required skills, separated by commas"/>
        <textarea className="control sm:col-span-2" name="description" aria-label="Job description" placeholder="Job description"/>
        <button className="primary" disabled={busy}>Track job</button><span role="status">{error}</span>
      </form>
    </details>
    <div className="grid items-center gap-2 sm:grid-cols-3">
      <input className="control" aria-label="Search tracker" placeholder="Role, company or notes" value={q} onChange={e=>setQ(e.target.value)}/>
      <select aria-label="Stage filter" className="control" value={stage} onChange={e=>setStage(e.target.value)}>
        <option value="">All stages</option>{states.map(s=><option key={s}>{s}</option>)}
      </select>
      <label><input type="checkbox" checked={onlyDue} onChange={e=>setOnlyDue(e.target.checked)}/> Due only</label>
    </div>
    {list.length===0&&<p>No matching applications. Track a posting or clear your filters.</p>}
    {list.map(a=><Row key={a.id} item={a} data={data} today={reminders.today} reload={reload}/>)}
    <Trend items={data.applications}/>
  </>;
}
