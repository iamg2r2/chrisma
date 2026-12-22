import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { demoMode, supabase } from "./supabase";
import "./style.css";

function App() {
  const [view,setView]=useState("welcome"),[session,setSession]=useState(null),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[code,setCode]=useState(""),[names,setNames]=useState(""),[invites,setInvites]=useState([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[isOperator,setIsOperator]=useState(false);

  useEffect(()=>{
    if("serviceWorker" in navigator) navigator.serviceWorker.register(import.meta.env.BASE_URL+"sw.js").catch(console.error);
    if(!supabase) return;
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const {data:listener}=supabase.auth.onAuthStateChange((_event,next)=>setSession(next));
    return ()=>listener.subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    let live=true;
    if(session){
      (async()=>{
        const userEmail=session.user?.email?.toLowerCase();
        if(userEmail==="georgegrroy@gmail.com"){
          const boot=await supabase.functions.invoke("participant-invites",{body:{action:"bootstrap_operator",email:userEmail}});
          if(live&&boot.data?.operator){setIsOperator(true);return;}
        }
        const {data,error}=await supabase.functions.invoke("participant-invites",{body:{action:"operator_status"}});
        if(live) setIsOperator(!error&&data?.operator===true);
      })();
    } else setIsOperator(false);
    return ()=>{live=false;};
  },[session]);

  async function signIn(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
    setBusy(false);setMessage(error?error.message:"Welcome back.");
  }
  async function register(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("participant-invites",{body:{action:"register",code:code.trim().toUpperCase(),email:email.trim().toLowerCase()}});
    setBusy(false);setMessage(error?.message||data?.error||data?.message||"Check your email for the secure account link.");
    if(!error&&data?.registered){setCode("");setView("login");}
  }
  async function createInvites(e){
    e.preventDefault();setBusy(true);setMessage("");setInvites([]);
    const list=names.split("\n").map(x=>x.trim()).filter(Boolean).map(display_name=>({display_name}));
    if(!list.length){setBusy(false);setMessage("Add at least one participant name.");return;}
    const {data,error}=await supabase.functions.invoke("participant-invites",{body:{action:"create_invites",invites:list}});
    setBusy(false);
    if(error||data?.error){setMessage(error?.message||data.error);return;}
    setInvites(data.invites||[]);setNames("");setMessage("Invitation codes created. Copy and share each code privately.");
  }
  async function signOut(){await supabase.auth.signOut();setSession(null);setView("welcome");}

  if(demoMode) return <main className="app-shell"><header className="topbar"><div className="wordmark"><span className="brand-spark">✳</span>chrisma</div><span className="top-note">THE CHRISTMAS DARE CLUB</span></header><section className="setup-card"><span className="mini-label">ONE LAST LITTLE SETUP</span><h1>Let’s get<br/><em>Chrisma</em> connected.</h1><p>The live registration flow is ready in the app code. Add the Supabase project URL and publishable key to your deployment environment, then set VITE_DEMO_MODE to false.</p><p>Project: <strong>rsnwqsypdldklqxywoor</strong></p></section></main>;

  return <main className="app-shell">
    <header className="topbar">
      <div className="wordmark"><span className="brand-spark">✳</span>chrisma</div>
      <span className="top-note">A CHRISTMAS DARE CLUB</span>
    </header>

    <section className="intro">
      <div className="intro-copy">
        <span className="mini-label">A LITTLE MISCHIEF. A LOT OF JOY.</span>
        <h1>Make someone’s<br/><em>Christmas.</em></h1>
        <p>A secret little circle of kind surprises, cheeky dares and happy moments.</p>
      </div>
      <div className="intro-art" aria-label="Illustrated happy gift character">
        <div className="confetti confetti-one">✦</div><div className="confetti confetti-two">✧</div>
        <div className="gift-character"><span className="gift-ribbon"></span><span className="gift-eyes">•　•</span><span className="gift-smile">⌣</span><span className="gift-cheek left"></span><span className="gift-cheek right"></span></div>
        <div className="art-caption">A tiny surprise<br/>goes a long way!</div>
      </div>
    </section>

    {session&&isOperator ? <section className="work-area">
      <div className="section-heading"><span className="mini-label">YOUR LITTLE CONTROL CORNER</span><h2>The Dare Desk <span>✳</span></h2><p>Start by adding the people in your Christmas circle.</p></div>
      <div className="paper-card operator-card">
        <div className="card-topline"><span>01 / INVITATIONS</span><span className="sticker">ORGANISER</span></div>
        <h3>Bring your people in.</h3><p className="card-copy">One participant name per line. Each invitation code can be used once and expires in 30 days.</p>
        <form onSubmit={createInvites}>
          <label htmlFor="participant-names">WHO’S IN YOUR CIRCLE?</label>
          <textarea id="participant-names" value={names} onChange={e=>setNames(e.target.value)} placeholder={"Alex\nJamie\nTaylor"} rows="6"/>
          <button className="action-button" disabled={busy}>{busy?"Making codes…":"Create invite codes ↗"}</button>
        </form>
        {invites.length>0&&<div className="invite-list">{invites.map(item=><div className="invite-row" key={item.code}><div><strong>{item.display_name}</strong><code>{item.code}</code></div><button type="button" onClick={()=>navigator.clipboard.writeText(item.code)}>Copy code</button></div>)}</div>}
        {message&&<p className="notice">{message}</p>}
        <button className="text-button" onClick={signOut}>Sign out</button>
      </div>
    </section> : session ? <section className="work-area">
      <div className="paper-card participant-card">
        <span className="mini-label">YOU’RE ON THE LIST!</span><div className="big-sticker">✳</div>
        <h2>You’re in.<br/><em>Lovely stuff.</em></h2>
        <p>Your sign-in is working. The participant game space is still being built, so the dares and secret assignments are not live yet.</p>
        <button className="text-button" onClick={signOut}>Sign out</button>
      </div>
    </section> : <section className="entry-layout">
      <div className="entry-aside">
        <span className="mini-label">HOW TO JOIN</span>
        <div className="mini-card yellow"><span className="card-number">01</span><div className="mini-illustration smile-illustration">☺</div><h3>Get your invite.</h3><p>Your organiser will give you a personal invitation code.</p></div>
        <div className="mini-card peach"><span className="card-number">02</span><div className="mini-illustration star-illustration">✦</div><h3>Step inside.</h3><p>Register once, then sign in whenever you return.</p></div>
      </div>
      <div className="paper-card entry-card">
        <div className="card-topline"><span>YOUR LITTLE INVITATION</span><span className="tiny-stars">✦ ✦ ✦</span></div>
        <h2>{view==="register"?"Save your spot.":"Come on in."}</h2>
        <p className="entry-subtitle">{view==="register"?"Have a code? Let’s get you into the circle.":"Already part of the circle? Pick up where you left off."}</p>
        <div className="mode-switch"><button className={view!=="register"?"selected":""} onClick={()=>{setView("login");setMessage("");}}>I’m participating</button><button className={view==="register"?"selected":""} onClick={()=>{setView("register");setMessage("");}}>I have an invite</button></div>
        <form onSubmit={view==="register"?register:signIn}>
          {view==="register"&&<><label htmlFor="invite-code">YOUR INVITATION CODE</label><input id="invite-code" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="ABCD-EF12-3456-7890" autoComplete="one-time-code" required/></>}
          <label htmlFor="email">EMAIL ADDRESS</label><input id="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/>
          {view==="login"&&<><label htmlFor="password">PASSWORD</label><input id="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></>}
          <button className="action-button" disabled={busy}>{busy?"One moment…":view==="register"?"Claim my invitation ↗":"Sign in ↗"}</button>
        </form>
        {message&&<p className="notice">{message}</p>}
        {view==="register"&&<p className="fine-print">Your invitation is single-use. We’ll send a secure account setup link to your email.</p>}
        <div className="entry-footer">A SMALL CIRCLE. A BIG FEELING. <span>♥</span></div>
      </div>
    </section>}

    <footer className="site-footer"><span>Made with a little extra cheer</span><span>✳</span><span>CHRISMA · DECEMBER</span></footer>
  </main>;
}

createRoot(document.getElementById("root")).render(<App />);
