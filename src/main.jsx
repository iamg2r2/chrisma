import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { demoMode, supabase } from "./supabase";
import "./style.css";

function App() {
  const [view,setView]=useState("welcome"),[session,setSession]=useState(null),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[code,setCode]=useState(""),[names,setNames]=useState(""),[invites,setInvites]=useState([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[isOperator,setIsOperator]=useState(false),[gameStatus,setGameStatus]=useState(null),[candidates,setCandidates]=useState([]),[chosen,setChosen]=useState(""),[dareText,setDareText]=useState(""),[myDares,setMyDares]=useState({received:[]}),[desk,setDesk]=useState([]),[participantToken,setParticipantToken]=useState(()=>sessionStorage.getItem("chrisma_participant_token")||""),[participantName,setParticipantName]=useState(""),[sharedPin,setSharedPin]=useState(""),[personalPin,setPersonalPin]=useState(""),[accessMode,setAccessMode]=useState("login"),[organiserPin,setOrganiserPin]=useState("");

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

  const participantHeaders=()=>participantToken?{headers:{Authorization:"Bearer "+participantToken}}:{};
  async function participantAccess(e){e.preventDefault();setBusy(true);setMessage("");const {data,error}=await supabase.functions.invoke("chrisma-access",{body:{action:accessMode,name:participantName.trim(),shared_pin:sharedPin,personal_pin:personalPin}});setBusy(false);if(error||data?.error){setMessage(error?.message||data.error);return;}sessionStorage.setItem("chrisma_participant_token",data.token);setParticipantToken(data.token);setParticipantName(data.display_name);setPersonalPin("");setMessage("Welcome, "+data.display_name+"!");}
  async function saveSharedPin(){setBusy(true);setMessage("");const {data,error}=await supabase.functions.invoke("chrisma-access",{body:{action:"operator_set_shared_pin",shared_pin:organiserPin}});setBusy(false);setMessage(error?.message||data?.error||"Shared game PIN saved.");if(!error&&!data?.error)setOrganiserPin("");}
  async function addParticipants(e){e.preventDefault();setBusy(true);setMessage("");const list=names.split("\n").map(x=>x.trim()).filter(Boolean);const {data,error}=await supabase.functions.invoke("chrisma-access",{body:{action:"operator_add_names",names:list}});setBusy(false);setMessage(error?.message||data?.error||(data?.created+" participants added."));if(!error&&!data?.error)setNames("");}
  async function signIn(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
    setBusy(false);setMessage(error?error.message:"Welcome back.");
  }
  async function resetPassword(){
    if(!email.trim()){setMessage("Enter your email address first.");return;}
    setBusy(true);setMessage("");
    const {error}=await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(),{redirectTo:window.location.origin+import.meta.env.BASE_URL});
    setBusy(false);setMessage(error?.message||"If an account exists for this email, a password reset link has been sent.");
  }

  async function register(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("participant-invites",{body:{action:"register",code:code.trim().toUpperCase(),email:email.trim().toLowerCase()}});
    setBusy(false);setMessage(error?.message||data?.error||data?.message||"Check your email for the secure account link.");
    if(!error&&data?.registered){setCode("");setPassword("");setView("login");}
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

  async function refreshGame(){
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"status"},...participantHeaders()});
    if(error){setMessage(error.message);return;}
    setGameStatus(data?.data||null);
    if(data?.data?.phase==="in_progress"&&!data?.data?.has_selected){
      const res=await supabase.functions.invoke("assignments",{body:{action:"candidates"},...participantHeaders()});
      if(!res.error)setCandidates(res.data?.data||[]);
    }
    if(data?.data?.phase==="completed"){
      const res=await supabase.functions.invoke("assignments",{body:{action:"my_dares"},...participantHeaders()});
      if(!res.error)setMyDares(res.data?.data||{received:[]});
    }
  }
  async function sendDare(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"submit_dare",dare_text:dareText.trim()},...participantHeaders()});
    setBusy(false);setMessage(error?.message||data?.error||"Your anonymous dare has been sent.");
    if(!error&&!data?.error){setDareText("");await refreshGame();}
  }
  async function loadDesk(){
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"desk_list"},...participantHeaders()});
    if(error)setMessage(error.message);else setDesk(data?.data||[]);
  }
  async function markPosted(id){
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"desk_mark_posted",dare_id:id},...participantHeaders()});
    if(error)setMessage(error.message);else{setDesk(items=>items.filter(item=>item.id!==id));setMessage("Marked as posted.");}
  }
  async function choosePerson(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"choose",target_participant_id:chosen},...participantHeaders()});
    setBusy(false);
    if(error){setMessage(error.message);await refreshGame();return;}
    setMessage(data?.data?.circle_completed?"The circle is complete!":"Your choice is safely recorded.");
    setChosen("");await refreshGame();
  }
  async function startGame(){
    setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"start"},...participantHeaders()});
    setBusy(false);setMessage(error?.message||"Private choices are now open.");
    await refreshGame();
  }
  async function signOut(){if(participantToken){await supabase.functions.invoke("chrisma-access",{body:{action:"logout",token:participantToken}});sessionStorage.removeItem("chrisma_participant_token");setParticipantToken("");}await supabase.auth.signOut();setSession(null);setView("welcome");setGameStatus(null);}

  useEffect(()=>{if((session&&!isOperator)||participantToken)refreshGame();},[session,isOperator,participantToken]);
  if(demoMode) return <main className="app-shell"><header className="topbar"><div className="wordmark"><span className="brand-spark">✳</span>chrisma</div><span className="top-note">THE CHRISTMAS DARE CLUB</span></header><section className="setup-card"><span className="mini-label">ONE LAST LITTLE SETUP</span><h1>Let’s get<br/><em>Chrisma</em> connected.</h1><p>The live participant PIN system is being prepared. Please try again shortly.</p></section></main>;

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
        <div className="card-topline"><span>01 / PARTICIPANTS</span><span className="sticker">ORGANISER</span></div>
        <h3>Bring your people in.</h3><p className="card-copy">Add one name per line. Participants create their own private PIN when they first enter.</p>
        <form onSubmit={addParticipants}>
          <label htmlFor="participant-names">WHO’S IN YOUR CIRCLE?</label>
          <textarea id="participant-names" value={names} onChange={e=>setNames(e.target.value)} placeholder={"Alex\nJamie\nTaylor"} rows="6"/>
          <button className="action-button" disabled={busy}>{busy?"Adding…":"Add participants ↗"}</button>
        </form>
        <div className="assignment-start"><h3>Set the shared game PIN</h3><p>Share this PIN privately with participants. Each person also creates their own personal PIN.</p><input type="password" inputMode="numeric" maxLength="10" value={organiserPin} onChange={e=>setOrganiserPin(e.target.value.replace(/\\D/g,""))} placeholder="6–10 digit shared PIN"/><button className="action-button" type="button" disabled={busy||organiserPin.length<6} onClick={saveSharedPin}>Save shared PIN ↗</button></div>
        {message&&<p className="notice">{message}</p>}
        <div className="assignment-start"><h3>Open the private circle</h3><p>Participants choose independently. Nobody is handed a turn, and assignments remain hidden until the full circle is validated.</p><button className="action-button" type="button" disabled={busy} onClick={startGame}>Open private choices ↗</button></div>
        <div className="assignment-start"><h3>Anonymous dare queue</h3><p>Only the recipient and dare are shown here. Copy each dare to the Christmas Dare Desk WhatsApp group, then mark it posted.</p><button className="text-button" type="button" onClick={loadDesk}>Refresh dare queue</button>{desk.map(item=><div className="dare-item" key={item.id}><strong>To: {item.recipient_name}</strong><p>{item.dare_text}</p><div><button type="button" onClick={()=>navigator.clipboard.writeText(item.dare_text)}>Copy dare</button><button type="button" onClick={()=>markPosted(item.id)}>Mark posted</button></div></div>)}</div>
        <button className="text-button" onClick={signOut}>Sign out</button>
      </div>
    </section> : participantToken ? <section className="work-area">
      <div className="paper-card participant-card">
        <span className="mini-label">YOUR PRIVATE CHRISMA SPACE</span><div className="big-sticker">✳</div>
        <h2>{gameStatus?.phase==="completed"?"The circle is closed.":gameStatus?.has_selected?"Your secret is safe.":"Welcome to the circle."}</h2>
        {gameStatus?.phase==="not_started"||!gameStatus ? <p>The organiser is getting the circle ready. Your private selection space will appear when choices open.</p> :
         gameStatus?.phase==="completed" ? <><p>Your secret assignment:</p><h3 className="assigned-name">{gameStatus.assigned_person||"Your person"}</h3><p>Only you can see who you are surprising. Keep it under wraps.</p></> :
         gameStatus?.has_selected ? <><p>Your choice has been recorded privately. We’ll reveal your person once the whole circle is complete.</p><p className="progress-note">{gameStatus.selection_count} of {gameStatus.participant_count} choices made</p></> :
         <><p>Choose one person from the circle. Your choice is private. You won’t be told who chose you.</p><form onSubmit={choosePerson}><label htmlFor="target-person">WHO WILL YOU SURPRISE?</label><select id="target-person" value={chosen} onChange={e=>setChosen(e.target.value)} required><option value="">Choose a person…</option>{candidates.map(p=><option key={p.participant_id} value={p.participant_id}>{p.display_name}</option>)}</select><button className="action-button" disabled={busy||!chosen}>{busy?"Saving…":"Keep my choice secret ↗"}</button></form><p className="progress-note">{gameStatus.selection_count} of {gameStatus.participant_count} choices made</p></>}
        {gameStatus?.phase==="completed"&&<div className="dare-compose"><h3>Send an anonymous dare</h3><p>Send a kind, fun dare to your assigned person. Your name stays private.</p><form onSubmit={sendDare}><textarea value={dareText} onChange={e=>setDareText(e.target.value)} placeholder="Write a little Christmas dare…" maxLength={500} required/><button className="action-button" disabled={busy||dareText.trim().length<3}>Send dare ↗</button></form><h3>Your received dares</h3>{(myDares.received||[]).length===0?<p>No dares yet. Check back soon!</p>:(myDares.received||[]).map(item=><div className="dare-item" key={item.id}><p>{item.text}</p></div>)}</div>}
        {message&&<p className="notice">{message}</p>}
        <button className="text-button" onClick={refreshGame}>Refresh status</button><button className="text-button" onClick={signOut}>Sign out</button>
      </div>
    </section> : participantToken ? <section className="work-area"><div className="paper-card participant-card"><span className="mini-label">YOUR PRIVATE CHRISMA SPACE</span><div className="big-sticker">✳</div><h2>{gameStatus?.phase==="completed"?"The circle is closed.":gameStatus?.has_selected?"Your secret is safe.":"Welcome to the circle."}</h2>{gameStatus?.phase==="not_started"||!gameStatus?<p>The organiser is getting the circle ready.</p>:gameStatus?.phase==="completed"?<><p>Your secret assignment:</p><h3 className="assigned-name">{gameStatus.assigned_person||"Your person"}</h3><p>Only you can see who you are surprising.</p></>:gameStatus?.has_selected?<><p>Your choice has been recorded privately.</p><p className="progress-note">{gameStatus.selection_count} of {gameStatus.participant_count} choices made</p></>:<><p>Choose one person from the circle.</p><form onSubmit={choosePerson}><label htmlFor="target-person">WHO WILL YOU SURPRISE?</label><select id="target-person" value={chosen} onChange={e=>setChosen(e.target.value)} required><option value="">Choose a person…</option>{candidates.map(p=><option key={p.participant_id} value={p.participant_id}>{p.display_name}</option>)}</select><button className="action-button" disabled={busy||!chosen}>{busy?"Saving…":"Keep my choice secret ↗"}</button></form></>}{gameStatus?.phase==="completed"&&<div className="dare-compose"><h3>Send an anonymous dare</h3><form onSubmit={sendDare}><textarea value={dareText} onChange={e=>setDareText(e.target.value)} placeholder="Write a little Christmas dare…" maxLength={500} required/><button className="action-button" disabled={busy||dareText.trim().length<3}>Send dare ↗</button></form><h3>Your received dares</h3>{(myDares.received||[]).map(item=><div className="dare-item" key={item.id}><p>{item.text}</p></div>)}</div>}{message&&<p className="notice">{message}</p>}<button className="text-button" onClick={refreshGame}>Refresh status</button><button className="text-button" onClick={signOut}>Sign out</button></div></section> : <section className="entry-layout"><div className="paper-card entry-card"><div className="card-topline"><span>YOUR LITTLE INVITATION</span><span className="tiny-stars">✦ ✦ ✦</span></div><h2>{accessMode==="setup"?"Create your private PIN.":"Come on in."}</h2><p className="entry-subtitle">Enter your name, the shared game PIN and your own personal PIN.</p><div className="mode-switch"><button className={accessMode==="login"?"selected":""} onClick={()=>{setAccessMode("login");setMessage("");}}>I’m participating</button><button className={accessMode==="setup"?"selected":""} onClick={()=>{setAccessMode("setup");setMessage("");}}>First time here</button></div><form onSubmit={participantAccess}><label htmlFor="participant-name">YOUR NAME</label><input id="participant-name" value={participantName} onChange={e=>setParticipantName(e.target.value)} placeholder="Name used by the organiser" required/><label htmlFor="shared-pin">SHARED GAME PIN</label><input id="shared-pin" type="password" inputMode="numeric" maxLength="10" value={sharedPin} onChange={e=>setSharedPin(e.target.value.replace(/\D/g,""))} required/><label htmlFor="personal-pin">YOUR PERSONAL PIN</label><input id="personal-pin" type="password" inputMode="numeric" maxLength="10" value={personalPin} onChange={e=>setPersonalPin(e.target.value.replace(/\D/g,""))} required/><button className="action-button" disabled={busy||participantName.trim().length===0||sharedPin.length<6||personalPin.length<6}>{busy?"One moment…":accessMode==="setup"?"Create my PIN ↗":"Sign in ↗"}</button></form>{message&&<p className="notice">{message}</p>}<div className="entry-footer">A SMALL CIRCLE. A BIG FEELING. <span>♥</span></div></div></section><div className="paper-card entry-card"><div className="card-topline"><span>YOUR LITTLE INVITATION</span><span className="tiny-stars">✦ ✦ ✦</span></div><h2>{accessMode==="setup"?"Create your private PIN.":"Come on in."}</h2><p className="entry-subtitle">Enter your name, the shared game PIN and your own personal PIN.</p><div className="mode-switch"><button className={accessMode==="login"?"selected":""} onClick={()=>{setAccessMode("login");setMessage("");}}>I’m participating</button><button className={accessMode==="setup"?"selected":""} onClick={()=>{setAccessMode("setup");setMessage("");}}>First time here</button></div><form onSubmit={participantAccess}><label htmlFor="participant-name">YOUR NAME</label><input id="participant-name" value={participantName} onChange={e=>setParticipantName(e.target.value)} placeholder="Name used by the organiser" autoComplete="name" required/><label htmlFor="shared-pin">SHARED GAME PIN</label><input id="shared-pin" type="password" inputMode="numeric" maxLength="10" value={sharedPin} onChange={e=>setSharedPin(e.target.value.replace(/\\D/g,""))} required/><label htmlFor="personal-pin">YOUR PERSONAL PIN</label><input id="personal-pin" type="password" inputMode="numeric" maxLength="10" value={personalPin} onChange={e=>setPersonalPin(e.target.value.replace(/\\D/g,""))} required/><button className="action-button" disabled={busy||participantName.trim().length===0||sharedPin.length<6||personalPin.length<6}>{busy?"One moment…":accessMode==="setup"?"Create my PIN ↗":"Sign in ↗"}</button></form>{message&&<p className="notice">{message}</p>}<div className="entry-footer">A SMALL CIRCLE. A BIG FEELING. <span>♥</span></div></div>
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
          {view==="login"&&<button className="text-button" type="button" disabled={busy} onClick={resetPassword}>Forgot password?</button>}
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
