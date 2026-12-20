"use client";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {api,request,ApiError,type ApplicationStats,type ScoredJobOut} from "@/lib/api";
import {JobCard} from "@/components/JobCard";
import {Documents,Tracker,useReminders,type Library} from "./Workspace";

const tabs=["Matches","Tracker","Documents"];
const initial:Library={applications:[],resumes:[],letters:[]};
export default function Dashboard(){
  const [tab,setTab]=useState("Matches");
  const [jobs,setJobs]=useState<ScoredJobOut[]>([]);
  const [stats,setStats]=useState<ApplicationStats|null>(null);
  const [data,setData]=useState<Library>(initial);
  const [ready,setReady]=useState(false);
  const [name,setName]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [q,setQ]=useState("");
  const [min,setMin]=useState(0);
  const [remote,setRemote]=useState(false);
  const [rules,setRules]=useState({prefer:"",hide:""});
  const reminders=useReminders(data);
  const load=useCallback(async()=>{
    setError("");
    try{
      const [profile,list,summary,workspace]=await Promise.all([
        api.getProfile().catch(e=>{if(e instanceof ApiError&&e.status===404)return null;throw e}),
        api.listJobs(),api.applicationStats(),request<Library>("/workspace")
      ]);
      setName(profile?.full_name||"");setJobs(list);setData(workspace);setStats(summary);setReady(true);
    }catch(e){
      setError(e instanceof ApiError&&e.status===401?"Check that your API tokens match.":"Could not sync the workspace. Check the local API and retry.");
    }
  },[]);
  useEffect(()=>{
    load();
    try{const raw=localStorage.getItem("agent.rules");if(raw)setRules(JSON.parse(raw))}catch{}
  },[load]);
  async function refresh(){
    setBusy(true);setMessage("");
    try{
      const r=await api.refreshJobs();
      setMessage(r.new+" new postings from "+r.fetched+" fetched. "+(r.errors.length?r.errors.length+" source errors.":""));
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Refresh failed.")}finally{setBusy(false)}
  }
  function update(key:"prefer"|"hide",value:string){
    const next={...rules,[key]:value};setRules(next);
    try{localStorage.setItem("agent.rules",JSON.stringify(next))}catch{}
  }
  const inList=(s:string,c:string)=>s.split(",").some(v=>v.trim().toLowerCase()===c.trim().toLowerCase());
  const shown=jobs.filter(({job:j,score:s})=>s.overall_score>=min&&(!remote||j.remote)&&
    !inList(rules.hide,j.company)&&[j.title,j.location,j.company,j.source,...j.tags].join(" ").toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a,b)=>Number(inList(rules.prefer,b.job.company))-Number(inList(rules.prefer,a.job.company)));
  const applied=["applied","interviewing","rejected","offer"].reduce((n,k)=>n+(stats?.counts[k]||0),0);
  return <main className="agent mx-auto max-w-4xl px-4 py-8">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-widest text-accent">Personal workspace</p>
        <h1 className="font-display text-3xl font-bold">Job Agent</h1></div>
      <div className="flex gap-2"><Link href="/profile" className="soft">Profile</Link>
        <button className="primary" disabled={busy||!name} onClick={refresh}>{busy?"Refreshing…":"Refresh jobs"}</button></div>
    </header>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[["Tracked",data.applications.length],["Sent",applied],["Response rate",applied?stats?.response_rate+"%":"—"],["Offer rate",applied?stats?.success_rate+"%":"—"]].map(([k,v])=>
        <div className="panel" key={k}><p>{k}</p><strong className="text-2xl">{ready?v:"…"}</strong></div>)}
    </div>
    <nav className="my-5 flex gap-1 rounded-xl bg-slate-200 p-1">{tabs.map(t=><button
      className="flex-1 rounded-lg px-1 py-2 text-sm font-semibold aria-pressed:bg-white aria-pressed:text-accent aria-pressed:shadow-sm"
      key={t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}{t==="Tracker"&&reminders.pending.length>0?" ("+reminders.pending.length+")":""}</button>)}</nav>
    {error&&<div role="alert" className="mb-4 text-bad">{error} <button className="soft" onClick={load}>Retry</button></div>}
    {!ready&&!error&&<p>Loading…</p>}
    {ready&&!name&&<div className="panel"><Link href="/profile">Create your profile</Link> to score jobs, track applications and make your master résumé.</div>}
    {ready&&name&&<section className="grid gap-4">
      {tab==="Documents"&&<Documents data={data} reload={load}/>}
      {tab==="Tracker"&&<Tracker data={data} reload={load} reminders={reminders}/>}
      {tab==="Matches"&&<>
        <div className="panel">
          <input className="control" placeholder="Search roles, employers, locations or skills" aria-label="Search matches" value={q} onChange={e=>setQ(e.target.value)}/>
          <div className="my-3 flex flex-wrap items-center gap-4 text-sm">
            <label>Minimum match · {min}% <input type="range" min={0} max={100} step={5} value={min} onChange={e=>setMin(+e.target.value)}/></label>
            <label><input type="checkbox" checked={remote} onChange={e=>setRemote(e.target.checked)}/> Remote only</label>
          </div>
          <details><summary>Company preferences</summary>
            <p>Enter exact names separated by commas. These filters stay in this browser.</p>
            <div className="grid gap-2 sm:grid-cols-2">{(["prefer","hide"] as const).map(k=><label key={k}>{k==="prefer"?"Show first":"Hide"}
              <input className="control" value={rules[k]} onChange={e=>update(k,e.target.value)}/></label>)}</div>
          </details>
        </div>
        <p role="status">{message} Showing {shown.length} of the top {jobs.length} matches.</p>
        {!shown.length&&<p>Refresh jobs, adjust the filters or add an external posting from Tracker.</p>}
        {shown.map((sj,i)=><JobCard key={sj.job.id} rank={i+1} scoredJob={sj} onChange={load}
          tracked={data.applications.some(a=>a.job_id===sj.job.id)}/>)}
      </>}
    </section>}
  </main>;
}
