import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { demoMode, supabase } from "./supabase";
import "./style.css";

function App() {
  const [view,setView]=useState("welcome"),[session,setSession]=useState(null),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[code,setCode]=useState(""),[names,setNames]=useState(""),[invites,setInvites]=useState([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[isOperator,setIsOperator]=useState(false),[gameStatus,setGameStatus]=useState(null),[candidates,setCandidates]=useState([]),[chosen,setChosen]=useState(""),[dareText,setDareText]=useState(""),[myDares,setMyDares]=useState({received:[]}),[desk,setDesk]=useState([]),[archive,setArchive]=useState([]),[deskDate,setDeskDate]=useState(""),[deskView,setDeskView]=useState("active"),[participantToken,setParticipantToken]=useState(()=>localStorage.getItem("chrisma_participant_token")||""),[participantName,setParticipantName]=useState(""),[participantNames,setParticipantNames]=useState([]),[sharedPin,setSharedPin]=useState(""),[personalPin,setPersonalPin]=useState(""),[showSharedPin,setShowSharedPin]=useState(false),[showPersonalPin,setShowPersonalPin]=useState(false),[accessMode,setAccessMode]=useState("login"),[organiserPin,setOrganiserPin]=useState(""),[selectedDare,setSelectedDare]=useState(null),[selectionStatus,setSelectionStatus]=useState([]),[statusLoading,setStatusLoading]=useState(false),[openDaresEnabled,setOpenDaresEnabled]=useState(false),[openCandidates,setOpenCandidates]=useState([]),[openRecipient,setOpenRecipient]=useState(""),[openDareText,setOpenDareText]=useState(""),[openDesk,setOpenDesk]=useState([]);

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
  useEffect(()=>{
    if(accessMode==="operator"||participantToken||demoMode)return;
    supabase.functions.invoke("chrisma-access",{body:{action:"list_names"}}).then(({data,error})=>{
      if(!error&&!data?.error)setParticipantNames(data?.names||[]);
    });
  },[accessMode,participantToken]);

  async function participantAccess(e){e.preventDefault();setBusy(true);setMessage("");const {data,error}=await supabase.functions.invoke("chrisma-access",{body:{action:accessMode,name:participantName.trim(),...(accessMode==="setup"?{shared_pin:sharedPin}:{}),personal_pin:personalPin}});setBusy(false);if(error||data?.error){setMessage(error?.message||data.error);return;}localStorage.setItem("chrisma_participant_token",data.token);setParticipantToken(data.token);setParticipantName(data.display_name);setPersonalPin("");setMessage("Welcome, "+data.display_name+"!");}
  async function saveSharedPin(){setBusy(true);setMessage("");const {data,error}=await supabase.functions.invoke("chrisma-access",{body:{action:"operator_set_shared_pin",shared_pin:organiserPin}});setBusy(false);setMessage(error?.message||data?.error||"Shared game PIN saved.");if(!error&&!data?.error)setOrganiserPin("");}
  async function addParticipants(e){e.preventDefault();setBusy(true);setMessage("");const list=names.split("\n").map(x=>x.trim()).filter(Boolean);const {data,error}=await supabase.functions.invoke("chrisma-access",{body:{action:"operator_add_names",names:list}});setBusy(false);setMessage(error?.message||data?.error||(data?.created+" participants added."));if(!error&&!data?.error)setNames("");}
  async function operatorSignIn(e){e.preventDefault();setBusy(true);setMessage("");const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});setBusy(false);setMessage(error?.message||"");}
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
    if(error){
      if(participantToken&&error.status===401){
        await supabase.functions.invoke("chrisma-access",{body:{action:"logout",token:participantToken}});
        localStorage.removeItem("chrisma_participant_token");
        setParticipantToken("");
        setMessage("Your private session has expired. Please sign in again.");
      } else setMessage(error.message||"Could not refresh your game status.");
      return;
    }
    setGameStatus(data?.data||null);
    if(data?.data?.phase==="in_progress"&&!data?.data?.has_selected){
      const res=await supabase.functions.invoke("assignments",{body:{action:"candidates"},...participantHeaders()});
      if(!res.error)setCandidates(res.data?.data||[]);
    } else setCandidates([]);
    const [daresRes,settingsRes]=await Promise.all([
      supabase.functions.invoke("assignments",{body:{action:"my_dares"},...participantHeaders()}),
      supabase.functions.invoke("assignments",{body:{action:"open_dare_settings"},...participantHeaders()})
    ]);
    if(!daresRes.error)setMyDares(daresRes.data?.data||{received:[],open_received:[]});
    if(!settingsRes.error){
      const enabled=!!settingsRes.data?.data?.enabled;
      setOpenDaresEnabled(enabled);
      if(enabled){
        const candidatesRes=await supabase.functions.invoke("assignments",{body:{action:"open_dare_candidates"},...participantHeaders()});
        if(!candidatesRes.error)setOpenCandidates(candidatesRes.data?.data||[]);
      } else setOpenCandidates([]);
    }
  }
  useEffect(()=>{
    if(!participantToken || gameStatus?.has_selected || gameStatus?.phase!=="in_progress") return;
    const timer=setInterval(()=>refreshGame(),5000);
    return ()=>clearInterval(timer);
  },[participantToken,gameStatus?.has_selected,gameStatus?.phase]);

  async function sendDare(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"submit_dare",dare_text:dareText.trim()},...participantHeaders()});
    setBusy(false);setMessage(error?.message||data?.error||"Your anonymous dare has been sent.");
    if(!error&&!data?.error){setDareText("");await refreshGame();}
  }
  async function sendOpenDare(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"submit_open_dare",recipient_participant_id:openRecipient,dare_text:openDareText.trim()},...participantHeaders()});
    setBusy(false);setMessage(error?.message||data?.error||"Your anonymous open dare is with the organiser for review.");
    if(!error&&!data?.error){setOpenDareText("");setOpenRecipient("");}
  }
  async function setOpenMode(enabled){
    setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"set_open_dares",enabled}});
    setBusy(false);
    if(error){setMessage(error.message||"Could not update Open Dare Mode.");return;}
    setOpenDaresEnabled(!!data?.data?.enabled);
    setMessage(enabled?"Open Dare Mode is now open!":"Open Dare Mode is now closed.");
  }
  async function rejectOpenDare(id){
    const {error}=await supabase.functions.invoke("assignments",{body:{action:"reject_open_dare",dare_id:id}});
    if(error){setMessage(error.message||"Could not reject this dare.");return;}
    setOpenDesk(items=>items.filter(item=>item.id!==id));
    setMessage("Open dare removed from the review queue.");
  }
  async function loadOpenDesk(){
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"open_dare_desk_list"}});
    if(error)setMessage(error.message||"Could not load open dares.");else setOpenDesk(data?.data||[]);
  }
  useEffect(()=>{
    if(session&&isOperator){
      supabase.functions.invoke("assignments",{body:{action:"open_dare_settings"}}).then(({data,error})=>{if(!error)setOpenDaresEnabled(!!data?.data?.enabled);});
      loadOpenDesk();
    }
  },[session,isOperator]);
  async function loadSelectionStatus(){
    setStatusLoading(true);
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"desk_selection_status"}});
    setStatusLoading(false);
    if(error){setMessage(error.message||"Could not load selection status.");return;}
    setSelectionStatus(data?.data||[]);
  }
  useEffect(()=>{if(session&&isOperator)loadSelectionStatus();},[session,isOperator]);
  async function loadDesk(){
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"desk_list"},...participantHeaders()});
    if(error)setMessage(error.message);else setDesk(data?.data||[]);
  }
  async function loadArchive(){
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"desk_archive_list"},...participantHeaders()});
    if(error)setMessage(error.message);else setArchive(data?.data||[]);
  }
  async function markPosted(id){
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"desk_mark_posted",dare_id:id},...participantHeaders()});
    if(error)setMessage(error.message);else{setDesk(items=>items.filter(item=>item.id!==id));setOpenDesk(items=>items.filter(item=>item.id!==id));setMessage("Posted and sent to the recipient's private space.");await loadArchive();await loadOpenDesk();}
  }
  async function choosePerson(e){
    e.preventDefault();setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"choose",target_participant_id:chosen},...participantHeaders()});
    setBusy(false);
    if(error){setMessage(error.message);await refreshGame();return;}
    setMessage("Your person is reserved. You can send your dare now.");
    setChosen("");await refreshGame();
  }
  async function startGame(){
    setBusy(true);setMessage("");
    const {data,error}=await supabase.functions.invoke("assignments",{body:{action:"start"},...participantHeaders()});
    setBusy(false);setMessage(error?.message||"Private choices are now open.");
    await refreshGame();
  }
  async function signOut(){if(participantToken){await supabase.functions.invoke("chrisma-access",{body:{action:"logout",token:participantToken}});localStorage.removeItem("chrisma_participant_token");setParticipantToken("");}await supabase.auth.signOut();setSession(null);setView("welcome");setGameStatus(null);setMyDares({received:[],open_received:[]});setOpenCandidates([]);setOpenDareText("");setOpenRecipient("");}

  useEffect(()=>{if((session&&!isOperator)||participantToken)refreshGame();},[session,isOperator,participantToken]);
  if(demoMode) return <main className="app-shell"><header className="topbar"><div className="jostel-wordmark" aria-label="JosTEL"><span>Jos</span><span>TEL</span></div><span className="top-note">THE CHRISTMAS DARE CLUB</span></header><section className="setup-card"><span className="mini-label">ONE LAST LITTLE SETUP</span><h1>Let’s get<br/><em>Chrisma</em> connected.</h1><p>The live participant PIN system is being prepared. Please try again shortly.</p></section></main>;

  return <main className="app-shell">
    <header className="topbar">
      <div className="jostel-wordmark" aria-label="JosTEL"><span>Jos</span><span>TEL</span></div>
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
      <div className="section-heading"><span className="mini-label">YOUR LITTLE CONTROL CORNER</span><h2>The Dare Desk <span>✳</span></h2><p>Manage participants and the anonymous dare queue without seeing who selected whom.</p></div>
      <div className="paper-card operator-card">
        <div className="card-topline"><span>01 / PARTICIPANTS</span><span className="sticker">ORGANISER</span></div>
        <h3>Bring your people in.</h3><p className="card-copy">One participant name per line. Participants create a simple 4-digit personal PIN on first entry.</p>
        <form onSubmit={addParticipants}><label htmlFor="participant-names">WHO’S IN YOUR CIRCLE?</label><textarea id="participant-names" value={names} onChange={e=>setNames(e.target.value)} placeholder={"Alex\nJamie\nTaylor"} rows="6"/><button className="action-button" disabled={busy}>{busy?"Adding…":"Add participants ↗"}</button></form>
        <div className="assignment-start"><h3>Set the shared game PIN</h3><p>Share it privately with participants. They also create their own personal PIN.</p><input type="password" inputMode="numeric" maxLength="10" value={organiserPin} onChange={e=>setOrganiserPin(e.target.value.replace(/\D/g,""))} placeholder="6–10 digit shared PIN"/><button className="action-button" type="button" disabled={busy||organiserPin.length<6} onClick={saveSharedPin}>Save shared PIN ↗</button></div>
        {message&&<p className="notice">{message}</p>}
        <div className="assignment-start"><h3>Open recipient selection</h3><p>Participants select one available person. Each selection immediately removes that person from everyone else’s pool.</p><button className="action-button" type="button" disabled={busy} onClick={startGame}>Open the selection pool ↗</button></div>
        <div className="assignment-start selection-status-panel"><div className="status-heading"><div><h3>Who’s picked their person?</h3><p>A quiet check-in for the organiser. Secret pairs stay private.</p></div><button className="text-button" type="button" onClick={loadSelectionStatus} disabled={statusLoading}>{statusLoading?"Checking…":"Refresh"}</button></div>{selectionStatus.length===0?<p className="queue-empty">No participants in the roster yet.</p>:<div className="selection-status-list">{selectionStatus.map(person=><div className="selection-status-row" key={person.participant_id}><span>{person.display_name}</span><span className={person.has_selected?"status-picked":"status-pending"}>{person.has_selected?"✓ Picked":"Not yet"}</span></div>)}</div>}</div>
        <div className="assignment-start open-dare-admin"><h3>Open Dare Mode</h3><p>Let participants send anonymous dares to anyone in the circle.</p><button type="button" className="action-button" disabled={busy} onClick={()=>setOpenMode(!openDaresEnabled)}>{openDaresEnabled?"Turn Open Dare Mode OFF":"Turn Open Dare Mode ON"}</button><p className="mode-status">{openDaresEnabled?"Open Dare Mode is ON.":"Open Dare Mode is OFF."}</p><div className="open-dare-queue-head"><h4>Open Dare review queue</h4><button type="button" className="text-button" onClick={loadOpenDesk}>Refresh</button></div>{openDesk.length===0?<p className="queue-empty">No open dares waiting for review.</p>:openDesk.map(item=><div className="dare-item open-dare-review-card" key={item.id}><strong>To: {item.recipient_name}</strong><span className="dare-date">{new Date(item.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})}</span><p>{item.dare_text}</p><div className="open-dare-review-actions"><button type="button" className="action-button" onClick={()=>markPosted(item.id)}>Approve & send ↗</button><button type="button" className="text-button" onClick={()=>rejectOpenDare(item.id)}>Reject</button></div></div>)}</div>
        <div className="assignment-start"><h3>Anonymous dare queue</h3><p>Only the recipient and dare are shown here. Copy each dare to the WhatsApp group, then mark it posted.</p><div className="desk-controls"><div className="desk-tabs"><button type="button" className={deskView==="active"?"selected":""} onClick={()=>{setDeskView("active");loadDesk();}}>Active queue</button><button type="button" className={deskView==="archive"?"selected":""} onClick={()=>{setDeskView("archive");loadArchive();}}>Archive</button></div><label className="desk-date-label">FILTER BY DATE<input type="date" value={deskDate} onChange={e=>setDeskDate(e.target.value)}/></label><button className="text-button" type="button" onClick={deskView==="active"?loadDesk:loadArchive}>Refresh {deskView==="active"?"queue":"archive"}</button></div>{deskView==="active"&&desk.length>0&&<div className="batch-actions"><button className="batch-copy-button" type="button" onClick={async()=>{const message="🎄 CHRISMA — TODAY'S DARES 🎄\n\n"+desk.map((item,index)=>(index+1)+". 🎯 "+item.recipient_name+"\n"+item.dare_text).join("\n\n")+"\n\nHave fun! ✨";if(navigator.share){try{await navigator.share({title:"Chrisma — Today's Dares",text:message});}catch(error){if(error.name!=="AbortError")await navigator.clipboard.writeText(message);}}else{await navigator.clipboard.writeText(message);}}}>Share with participants · {desk.length} dares</button><button className="batch-copy-secondary" type="button" onClick={()=>navigator.clipboard.writeText("🎄 CHRISMA — TODAY'S DARES 🎄\n\n"+desk.map((item,index)=>(index+1)+". 🎯 "+item.recipient_name+"\n"+item.dare_text).join("\n\n")+"\n\nHave fun! ✨")}>Copy message</button></div>}{deskView==="active"&&desk.length===0&&<p className="queue-empty">No dares waiting right now.</p>}{deskView==="archive"&&archive.length===0&&<p className="queue-empty">No posted dares in the archive yet.</p>}{(deskView==="active"?desk:archive).filter(item=>!deskDate||new Date(deskView==="active"?item.created_at:item.posted_at||item.created_at).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})===deskDate).map(item=><button type="button" className="dare-item dare-queue-card" key={item.id} onClick={()=>setSelectedDare(item)}><span className="dare-card-kicker">{deskView==="active"?"✳ ANONYMOUS DARE":"✓ ARCHIVED DARE"}</span><strong>To: {item.recipient_name}</strong><span className="dare-date">{new Date(deskView==="active"?item.created_at:item.posted_at||item.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})}</span><p>{item.dare_text}</p><span className="dare-card-hint">Tap to open ↗</span></button>)}{selectedDare&&<div className="dare-modal-backdrop" role="presentation" onClick={()=>setSelectedDare(null)}><section className="dare-modal" role="dialog" aria-modal="true" aria-labelledby="dare-modal-title" onClick={e=>e.stopPropagation()}><button type="button" className="dare-modal-close" aria-label="Close dare" onClick={()=>setSelectedDare(null)}>×</button><span className="dare-card-kicker">✳ A LITTLE SURPRISE</span><h2 id="dare-modal-title">A dare for {selectedDare.recipient_name}</h2><div className="dare-modal-paper"><span>YOUR DARE</span><p>{selectedDare.dare_text}</p></div><div className="dare-modal-actions"><button type="button" onClick={()=>navigator.clipboard.writeText("A dare for "+selectedDare.recipient_name+": "+selectedDare.dare_text)}>Copy dare</button>{deskView==="active"&&<button type="button" className="modal-posted" onClick={async()=>{await markPosted(selectedDare.id);setSelectedDare(null);}}>Mark posted</button>}</div><p className="dare-modal-note">Sender stays anonymous.</p></section></div>}</div>
        <button className="text-button" onClick={signOut}>Sign out</button>
      </div>
    </section> : participantToken ? <section className="work-area">
      <div className="paper-card participant-card"><span className="mini-label">YOUR PRIVATE CHRISMA SPACE</span><div className="big-sticker">✳</div>
        <h2>{gameStatus?.phase==="completed"?"Your person is selected.":gameStatus?.has_selected?"Your person is selected.":"Welcome to the circle."}</h2>
        {!gameStatus||gameStatus.phase==="not_started"?<p>The organiser is getting the pool ready. You can select an available person as soon as it opens.</p>:gameStatus.phase==="completed"?<><p>You selected:</p><h3 className="assigned-name">{gameStatus.assigned_person||"Your person"}</h3><p>Your selection is private.</p></>:gameStatus.has_selected?<><p>Your person is reserved. You can send your dare now.</p></>:<><p>Choose one available person. The pool updates as people are selected.</p><form onSubmit={choosePerson}><label htmlFor="target-person">WHO WILL YOU SURPRISE?</label><select id="target-person" value={chosen} onChange={e=>setChosen(e.target.value)} required><option value="">Choose a person…</option>{candidates.map(p=><option key={p.participant_id} value={p.participant_id}>{p.display_name}</option>)}</select><button className="action-button" disabled={busy||!chosen}>{busy?"Saving…":"Keep my choice secret ↗"}</button></form></>}
        {gameStatus?.has_selected&&<div className="dare-compose"><h3>Send a Secret Pair Dare</h3><p>Your name stays private.</p><form onSubmit={sendDare}><textarea value={dareText} onChange={e=>setDareText(e.target.value)} placeholder="Write a little dare for your person…" maxLength={500} required/><button className="action-button" disabled={busy||dareText.trim().length<3}>Send secret-pair dare ↗</button></form></div>}
        <div className="private-dare-streams">
          <section className="private-dare-section"><h3>🎁 Secret Pair Dares</h3>{(myDares.received||[]).length===0?<p className="queue-empty">No secret-pair dares just yet.</p>:(myDares.received||[]).map(item=><div className="dare-item" key={item.id}><p>{item.text}</p><span className="dare-date">Anonymous surprise</span></div>)}</section>
          <section className="private-dare-section"><h3>🎉 Open Dares</h3>{(myDares.open_received||[]).length===0?<p className="queue-empty">No open dares just yet.</p>:(myDares.open_received||[]).map(item=><div className="dare-item" key={item.id}><p>{item.text}</p><span className="dare-date">Anonymous surprise</span></div>)}</section>
        </div>
        {openDaresEnabled&&<div className="dare-compose open-dare-compose"><h3>🎉 Send an Open Dare</h3><p>Choose anyone in the circle. The organiser will review it before it appears.</p><form onSubmit={sendOpenDare}><label htmlFor="open-dare-recipient">WHO WILL YOU DARE?</label><select id="open-dare-recipient" value={openRecipient} onChange={e=>setOpenRecipient(e.target.value)} required><option value="">Choose someone…</option>{openCandidates.map(p=><option key={p.participant_id} value={p.participant_id}>{p.display_name}</option>)}</select><textarea value={openDareText} onChange={e=>setOpenDareText(e.target.value)} placeholder="Write a fun, kind dare…" maxLength={500} required/><button className="action-button" disabled={busy||!openRecipient||openDareText.trim().length<3}>Send open dare ↗</button></form></div>}
        {message&&<p className="notice">{message}</p>}<button className="text-button" onClick={refreshGame}>Refresh status</button><button className="text-button" onClick={signOut}>Sign out</button>
      </div>
    </section> : <section className="entry-layout">
      <div className="paper-card entry-card"><div className="card-topline"><span>YOUR LITTLE INVITATION</span><span className="tiny-stars">✦ ✦ ✦</span></div>
        <h2>{accessMode==="setup"?"Create your private PIN.":accessMode==="operator"?"Dare Desk sign in.":"Come on in."}</h2>
        <p className="entry-subtitle">{accessMode==="operator"?"Authorised organiser access.":accessMode==="setup"?"First time? Enter your name, the shared game PIN and create a 4-digit personal PIN.":"Enter your name and your 4-digit personal PIN."}</p>
        {accessMode!=="operator"&&<div className="mode-switch"><button className={accessMode==="login"?"selected":""} onClick={()=>{setAccessMode("login");setMessage("");}}>I’m participating</button><button className={accessMode==="setup"?"selected":""} onClick={()=>{setAccessMode("setup");setMessage("");}}>First time here</button></div>}
        {accessMode==="operator"?<form onSubmit={operatorSignIn}><label htmlFor="email">OPERATOR EMAIL</label><input id="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required/><label htmlFor="password">PASSWORD</label><input id="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="action-button" disabled={busy}>{busy?"One moment…":"Sign in ↗"}</button></form>:<form onSubmit={participantAccess}><label htmlFor="participant-name">SELECT YOUR NAME</label><select id="participant-name" value={participantName} onChange={e=>setParticipantName(e.target.value)} required><option value="">Choose your name…</option>{participantNames.map(name=><option key={name} value={name}>{name}</option>)}</select>{accessMode==="setup"&&<><label htmlFor="shared-pin">SHARED GAME PIN · FIRST TIME ONLY</label><div className="pin-field"><input id="shared-pin" type={showSharedPin?"text":"password"} inputMode="numeric" maxLength="10" value={sharedPin} onChange={e=>setSharedPin(e.target.value.replace(/\D/g,""))} required/><button type="button" className="pin-toggle" aria-label={showSharedPin?"Hide shared PIN":"Show shared PIN"} onClick={()=>setShowSharedPin(v=>!v)}>{showSharedPin?"Hide":"Show"}</button></div></>}<label htmlFor="personal-pin">YOUR 4-DIGIT PERSONAL PIN</label><div className="pin-field"><input id="personal-pin" type={showPersonalPin?"text":"password"} inputMode="numeric" maxLength="4" value={personalPin} onChange={e=>setPersonalPin(e.target.value.replace(/\D/g,""))} required/><button type="button" className="pin-toggle" aria-label={showPersonalPin?"Hide personal PIN":"Show personal PIN"} onClick={()=>setShowPersonalPin(v=>!v)}>{showPersonalPin?"Hide":"Show"}</button></div><button className="action-button" disabled={busy||participantName.trim().length===0||(accessMode==="setup"&&sharedPin.length<6)||personalPin.length!==4}>{busy?"One moment…":accessMode==="setup"?"Create my PIN ↗":"Sign in ↗"}</button></form>}
        {message&&<p className="notice">{message}</p>}<button className="text-button" type="button" onClick={()=>{setAccessMode(accessMode==="operator"?"login":"operator");setMessage("");}}>Dare Desk operator sign in</button><div className="entry-footer">A SMALL CIRCLE. A BIG FEELING. <span>♥</span></div>
      </div>
    </section>}

    <footer className="site-footer"><span>Made with a little extra cheer</span><span>✳</span><span>CHRISMA · DECEMBER</span></footer>
  </main>;
}

createRoot(document.getElementById("root")).render(<App />);
